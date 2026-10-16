'use server';

import { updateTag } from 'next/cache';

import { createAction } from '@/lib/actions/create-action';
import { invalidateScholar } from '@/lib/cache/scholar-tags';
import { fail, ok } from '@/lib/actions/errors';
import { createClient } from '@/lib/supabase/server';

import { hideReview } from './hide-review';

/*
  Nothing but async functions is exported from this file, and that is a hard
  requirement rather than a preference — see the note at the top of ./schemas.ts.
  The schemas that used to live here broke an unrelated form on an unrelated page
  the moment a client component pulled this module into the SSR graph.
*/
import {
  hideReviewSchema,
  moderateRequestSchema,
  resolveContactMessageSchema,
  resolveReportSchema,
  reportSubjectSchema,
  suspendSchema,
} from './schemas';

/**
 * Close out a contact message.
 *
 * `auth: 'moderator'` is the *convenience* gate; the boundary is the UPDATE policy
 * on `contact_messages` (migration 0035), which reads
 * `(is_staff() and topic <> 'safeguarding') or is_admin()`. A moderator's update of
 * a safeguarding row therefore matches no rows and changes nothing — which is why
 * the zero-row case below is reported as a refusal rather than as success. Filtering
 * by topic here instead would turn a database guarantee into a UI convention.
 *
 * Uses the caller's own client, never the admin client: `handled_by` must be the
 * person who actually decided, and the only way to guarantee that is to let RLS
 * decide whether they were allowed to.
 */
export const resolveContactMessage = createAction(
  {
    name: 'contact.resolve',
    schema: resolveContactMessageSchema,
    auth: 'moderator',
    // Named, so `read_audit_log()` can keep a safeguarding message's row — and with
    // it the admin who closed it — away from a moderator (migration 0043).
    audit: { subject: (input) => ({ type: 'contact_message', id: input.messageId }) },
  },
  async (ctx, input) => {
    const supabase = await createClient();

    const { data, error } = await supabase
      .from('contact_messages')
      .update({
        status: input.status,
        resolution: input.resolution ?? null,
        handled_by: ctx.userId!,
        handled_at: new Date().toISOString(),
      })
      .eq('id', input.messageId)
      .select('id');

    if (error) {
      console.error('[contact.resolve]', error.message);
      return fail('INTERNAL', 'Could not record that decision.');
    }

    if (!data || data.length === 0) {
      return fail(
        'FORBIDDEN',
        'That message is not yours to close — safeguarding messages are handled by an admin.',
      );
    }

    return ok({ status: input.status });
  },
);

/**
 * Close out a report.
 *
 * `audit: false`, deliberately: `resolve_report()` writes the audit row itself —
 * `report.<status>`, subject `report`, in the same transaction as the decision —
 * and `read_audit_log()` partitions it by joining `reports`. This action used to
 * write a second, subject-less `moderation.resolve` row as well, which no join can
 * partition, so every moderator could read "Admin X resolved something at 14:02"
 * for each safeguarding report they are not allowed to know exists (migration 0043).
 */
export const resolveReport = createAction(
  { name: 'moderation.resolve', schema: resolveReportSchema, auth: 'moderator', audit: false },
  async (_ctx, input) => {
    const supabase = await createClient();

    const { data: report, error } = await supabase.rpc('resolve_report', {
      p_report_id: input.reportId,
      p_status: input.status,
      p_resolution: input.resolution ?? undefined,
    });

    if (error) {
      // The safeguarding partition, refused by the function rather than by
      // hiding a nav link.
      if (error.message.includes('admin-only')) {
        return fail('FORBIDDEN', 'Safeguarding reports can only be handled by an admin.');
      }
      console.error('[moderation.resolve]', error.message);
      return fail('INTERNAL', 'Could not record that decision.');
    }

    const row = report as unknown as {
      subject_type: string;
      subject_id: string;
      is_safeguarding: boolean;
    };

    // One shape on both paths, so the caller never has to narrow to find out
    // whether a warning is possible.
    let warning: string | undefined;

    if (input.hideSubject && row.subject_type === 'review') {
      // One implementation, shared with `setReviewHidden` below — see
      // ./hide-review.ts for why there used to be two and what drifted.
      //
      // A safeguarding resolution is *not* copied into `hidden_reason`. That column
      // is readable by every moderator on `/admin/reviews`, and the resolution of a
      // child-safety report is admin-only (docs/03 UF-7) — the same leak the audit
      // trail had, through a different column. The report id goes with it, so the
      // audit row `moderate_review()` writes is partitioned with the report.
      const { error: hideError } = await hideReview(
        row.subject_id,
        true,
        row.is_safeguarding ? undefined : input.resolution,
        input.reportId,
      );

      // The report *is* resolved and that cannot be rolled back from here, so this
      // is a warning rather than a failure. Silence would be worse than either: it
      // would leave a moderator believing the review was taken down when it is
      // still on the scholar's public profile.
      if (hideError) {
        warning = `The report was closed, but the review could not be hidden. ${hideError}`;
      }
    }

    if (input.hideSubject && row.subject_type === 'request') {
      // The same rule as the review above, through `moderate_request()` (0046):
      // the reason is the moderator's note when there is one and the report's
      // category when there is not, and it lives in the audit row — which is
      // partitioned by `after.report_id` — never on the request its owner reads.
      const { error: takedownError } = await supabase.rpc('moderate_request', {
        p_request_id: row.subject_id,
        p_remove: true,
        p_reason: input.resolution || undefined,
        p_report_id: input.reportId,
      });

      if (takedownError) {
        console.error('[moderation.resolve] takedown', takedownError.message);
        warning =
          'The report was closed, but the request could not be taken down. Try again from Requests.';
      }
    }

    return ok({ status: input.status, warning });
  },
);

/**
 * Hide or restore a review directly, from `/admin/reviews`.
 *
 * Separate entry point from `resolveReport` because it answers a different
 * question — "this review should not be public", with no report behind it — but the
 * *mechanics* are shared, which is the part that had drifted.
 */
export const setReviewHidden = createAction(
  {
    name: 'moderation.hideReview',
    schema: hideReviewSchema,
    auth: 'moderator',
    rateLimit: { bucket: 'admin:review', limit: 60, windowSec: 60 * 60 },
    // `moderate_review()` writes `review.hide` / `review.restore` with the
    // before/after and the reason, in the same transaction as the change. This
    // used to be a createAction row named `moderation.hideReview` for both
    // directions with no payload, so hiding and restoring were indistinguishable
    // in the trail (migration 0046).
    audit: false,
  },
  async (_ctx, input) => {
    const { error } = await hideReview(input.reviewId, input.hidden, input.reason);
    if (error) return fail('INTERNAL', error);
    return ok({ hidden: input.hidden });
  },
);

/**
 * Suspend or restore an account. The one implementation.
 *
 * There were two — this one and `admin.suspend` in `features/admin/actions.ts` —
 * and only the admin copy had a caller, so the copy that was maintained was the
 * one nobody used. They had already drifted in four ways, each of which was a
 * defect in one direction or the other:
 *
 *   * **`auth`**: `'admin'` here, `'moderator'` there. Three sources disagreed:
 *     `suspend_user()` gates on `is_staff()`, `docs/10-dashboard-flows.md` §3
 *     "Moderation" lists suspend in the *moderator's* triage set, and
 *     `docs/08-api-design.md` §5 called the same action admin-only. Converged on
 *     `'moderator'` — it matches the database boundary, it matches the triage flow,
 *     it is what the live caller already used, and `resolveReport` beside it is
 *     `'moderator'` too. docs/08 has been corrected rather than left to disagree.
 *   * **`reason`**: required always here, so `Restore` failed validation;
 *     optional there with a hand-rolled check in the handler. Now one
 *     `superRefine` in `./schemas.ts` requires it only when suspending.
 *   * **Cache**: only this copy invalidated `scholars`/`cities`. Without that,
 *     suspending unlists the scholar in the database and leaves them on the
 *     cached browse and city pages — visible to the public, gone from the admin
 *     table. That was live.
 *   * **Sessions**: both called `auth.admin.signOut(input.userId, 'global')`,
 *     which **never worked**. `GoTrueAdminApi.signOut(jwt, scope)` takes an access
 *     token, not a user id; a uuid gets 403 `bad_jwt`. Migration 0036 moves the
 *     revocation into `suspend_user()` itself, where it deletes the GoTrue session
 *     rows in the same transaction as the flag — which invalidates the outstanding
 *     access token too, because GoTrue checks the `session_id` claim on every
 *     `/user` call and that is how `lib/auth/session.ts` resolves identity. So
 *     there is deliberately no session call left here: one transaction, no half
 *     state, nothing to swallow.
 *
 * `docs/08-api-design.md` §5 names this pair `suspendUser` / `unsuspendUser`; it is
 * one action with a boolean because the audit trail, the rate limit and the reason
 * rule are identical and a second export would only be a second thing to keep in
 * step.
 */
export const setSuspension = createAction(
  {
    name: 'moderation.suspend',
    schema: suspendSchema,
    auth: 'moderator',
    rateLimit: { bucket: 'admin:suspend', limit: 60, windowSec: 60 * 60 },
    // `suspend_user()` writes `user.suspend` / `user.unsuspend` against the
    // profile, with the reason, in the same transaction. A second subject-less row
    // here was a duplicate that the teacher's History could not find.
    audit: false,
  },
  async (ctx, input) => {
    // The database refuses this too (`suspend_user()` raises 42501 on self-
    // suspension). Kept here for the message: "you cannot suspend your own
    // account" is worth saying in the product's own words.
    if (input.userId === ctx.userId) {
      return fail('FORBIDDEN', 'You cannot suspend your own account.');
    }

    const supabase = await createClient();
    const { error } = await supabase.rpc('suspend_user', {
      p_user_id: input.userId,
      p_reason: input.reason ?? '',
      p_suspend: input.suspend,
    });

    if (error) {
      // 42501 — the function's own guards: not staff, or suspending yourself.
      // Surfaced verbatim because both messages are already user-facing English.
      if (error.code === '42501') return fail('FORBIDDEN', error.message);
      console.error('[moderation.suspend]', error.message);
      return fail('INTERNAL', 'Could not update that account.');
    }

    // A suspended scholar is unlisted by `suspend_user()`, so the cached browse
    // and city pages have to be told — and so does the profile itself:
    // `getScholarBySlug` is cached for days under `scholar:<slug>`, and without
    // that tag a suspended teacher's page stayed up, bookable, after the database
    // had unlisted it. `updateTag`, not `revalidateTag`: staff must see the effect
    // on the next render, not eventually.
    //
    // The slug is read *after* the RPC, under the caller's session: staff read
    // every scholar row, and a non-scholar account simply has none.
    const { data: scholar } = await supabase
      .from('scholars')
      .select('slug')
      .eq('id', input.userId)
      .maybeSingle();
    invalidateScholar({ scholarId: input.userId, slug: scholar?.slug ?? null });
    updateTag('cities');

    return ok({ suspended: input.suspend });
  },
);

/**
 * Raise a report (PRD TS-5).
 *
 * `is_safeguarding` is set from the reason the *reporter* chose, in the caller, so
 * routing to the admin-only partition never depends on a moderator noticing later.
 */
export const reportSubject = createAction(
  {
    name: 'moderation.report',
    schema: reportSubjectSchema,
    auth: 'authenticated',
    rateLimit: 'report',
    // Named, so the row joins to `reports` and inherits the safeguarding partition.
    // Subject-less, it told every moderator who had just reported something,
    // including the reporters of child-safety reports (migration 0043).
    audit: {
      subject: (_input, data: { reportId: string }) => ({ type: 'report', id: data.reportId }),
    },
  },
  async (ctx, input) => {
    const supabase = await createClient();
    // The reporter can read their own report back (`reports_read`), so the id
    // comes from the same statement rather than from a second query.
    const { data: report, error } = await supabase
      .from('reports')
      .insert({
        reporter_id: ctx.userId!,
        subject_type: input.subjectType,
        subject_id: input.subjectId,
        reason: input.reason,
        details: input.details ?? null,
        is_safeguarding: input.isSafeguarding,
      })
      .select('id')
      .single();

    if (error || !report) {
      console.error('[moderation.report]', error?.message);
      return fail('INTERNAL', 'Could not send that report.');
    }

    return ok({ reported: true, reportId: report.id });
  },
);

/**
 * Take a request off the board, or put it back — from `/admin/requests`.
 *
 * The report queue reaches the same function through `resolveReport`'s
 * `hideSubject`; this is the path for a request nobody has reported yet.
 *
 * `audit: false` because `moderate_request()` (migration 0046) writes
 * `request.remove` / `request.restore` itself, with the before/after and the
 * reason, in the same transaction as the change — and notifies the owner and any
 * waiting applicants, in neutral words, from the same place. Staffness is checked
 * there as well as here: staff cannot UPDATE `requests` under RLS at all, which
 * is why the function exists.
 */
export const setRequestRemoved = createAction(
  {
    name: 'moderation.moderateRequest',
    schema: moderateRequestSchema,
    auth: 'moderator',
    rateLimit: { bucket: 'admin:request', limit: 60, windowSec: 60 * 60 },
    audit: false,
  },
  async (_ctx, input) => {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc('moderate_request', {
      p_request_id: input.requestId,
      p_remove: input.remove,
      p_reason: input.reason || undefined,
    });

    if (error) {
      // 42501 — not staff, or a moderator reversing an admin's takedown. The
      // function's message is already written to be shown.
      if (error.code === '42501') return fail('FORBIDDEN', capitalise(error.message));
      if (error.code === 'P0002') return fail('NOT_FOUND', 'That request no longer exists.');
      console.error('[moderation.moderateRequest]', error.message);
      return fail('INTERNAL', 'Could not update that request.');
    }

    // No cache tag: request reads are deliberately uncached (features/requests/
    // queries.ts), so the board stops showing it on the very next render.
    return ok({ removed: input.remove, removedAt: data ?? null });
  },
);

function capitalise(message: string): string {
  return message.charAt(0).toUpperCase() + message.slice(1) + (message.endsWith('.') ? '' : '.');
}
