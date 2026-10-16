-- ═════════════════════════════════════════════════════════════════════════════
-- 0036 · Suspension actually revokes sessions
--
-- `docs/09-auth-flow.md` §8 promised: "Where immediacy matters — suspension —
-- `suspendUser` calls `auth.admin.signOut(userId, 'global')` to kill sessions
-- now", and §9 listed "Global sign-out on suspension/demotion" as the control
-- against stale privileges. **Neither worked.**
--
-- `GoTrueAdminApi.signOut(jwt, scope)` takes an *access token*, not a user id: it
-- issues `POST /logout?scope=global` with `Authorization: Bearer <jwt>`. Passing a
-- uuid therefore gets a 403 `bad_jwt` — measured against the local stack:
--
--   {"code":403,"error_code":"bad_jwt",
--    "msg":"invalid JWT: unable to parse or verify signature,
--           token is malformed: token contains an invalid number of segments"}
--
-- Both copies of the action (`features/admin` and `features/moderation`) made that
-- call, one swallowing the error into a `console.error` and one turning it into a
-- warning nobody saw because that copy had no callers. So a suspended account kept
-- a working session, and the paperwork said otherwise. The API offers no
-- revoke-by-user-id, so this cannot be fixed in TypeScript.
--
-- What it is replaced with, and why this is better rather than merely different:
--
--   * Deleting `auth.sessions` for the user makes GoTrue reject the *already
--     issued* access token, not just the refresh token. Measured on the same
--     stack, with a token that is still signature-valid and unexpired:
--       {"code":403,"error_code":"session_not_found",
--        "msg":"Session from session_id claim in JWT does not exist"}
--     Every Noor code path resolves identity through `supabase.auth.getUser()`
--     (`lib/auth/session.ts`), which is that endpoint — so proxy, guards and
--     `createAction()` all see "no session" on the suspended user's very next
--     request. That is the immediacy the plan asked for.
--   * It happens inside `suspend_user()`, in the same transaction as the profile
--     flag, the unlisting and the audit row. The old design was a second network
--     call after the commit, which is the shape that produces "flagged but still
--     signed in" and reports success anyway.
--   * `refresh_tokens.session_id` is `ON DELETE CASCADE`, so the refresh chain
--     goes with it. The explicit delete by `user_id` afterwards catches any token
--     row with a null `session_id` (pre-session-tracking GoTrue rows).
--
-- Residual, stated rather than glossed: PostgREST validates a JWT's signature and
-- expiry only — it does not ask GoTrue whether the session still exists. Somebody
-- holding a captured access token and talking to `/rest/v1` directly, bypassing
-- the app, keeps `auth.uid()` until the token expires (1 h). The app itself is
-- closed on the next request; closing the raw-API window would mean putting
-- `suspended_at is null` into RLS on every table, which is a separate decision
-- and is recorded in `docs/09-auth-flow.md` §9.
--
-- Recreated from the 0017 body, which is its only ancestor (checked: no migration
-- between 0018 and 0035 touches this function). Everything 0017 did is preserved.
-- ═════════════════════════════════════════════════════════════════════════════

create or replace function public.suspend_user(
  p_user_id uuid,
  p_reason  text,
  p_suspend boolean default true
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_staff() then
    raise exception 'staff only' using errcode = '42501';
  end if;

  if p_user_id = (select auth.uid()) then
    raise exception 'you cannot suspend your own account' using errcode = '42501';
  end if;

  update public.profiles
     set suspended_at = case when p_suspend then now() else null end,
         suspended_reason = case when p_suspend then p_reason else null end
   where id = p_user_id;

  -- A suspended scholar disappears from search immediately. Unsuspending does
  -- NOT auto-relist: coming back is the scholar's decision, not ours.
  if p_suspend then
    update public.scholars set status = 'suspended'
     where id = p_user_id and status = 'listed';
  end if;

  -- Sessions. See the header: this is the part that used to be a broken call from
  -- the action layer. Deleting the session row invalidates the outstanding access
  -- token as well as the refresh chain, because GoTrue checks the `session_id`
  -- claim against this table on every `/user` call.
  if p_suspend then
    delete from auth.sessions where user_id = p_user_id;
    delete from auth.refresh_tokens where user_id = p_user_id::text;
  end if;

  insert into public.audit_log (actor_id, action, subject_type, subject_id, after)
  values (
    (select auth.uid()),
    case when p_suspend then 'user.suspend' else 'user.unsuspend' end,
    'profile', p_user_id::text,
    jsonb_build_object('reason', p_reason)
  );
end;
$$;

comment on function public.suspend_user(uuid, text, boolean) is
  'Suspends or restores an account: profile flag, unlisting, GoTrue session '
  'revocation and the audit row, in one transaction. Session deletion is what '
  'makes suspension immediate — GoTrue rejects an outstanding access token whose '
  'session_id no longer exists, so every app path that calls getUser() sees a '
  'signed-out user on the next request. Staff-only, and never self-service.';

-- Unchanged from 0017, restated because `create or replace` does not alter them
-- and a reader should not have to go back three files to know who can call this.
revoke execute on function public.suspend_user(uuid, text, boolean) from public, anon;
grant execute on function public.suspend_user(uuid, text, boolean) to authenticated, service_role;
