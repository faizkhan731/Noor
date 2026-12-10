# Noor — Operational runbooks

For the person on call, who may not be the person who wrote the code. Each runbook states what to
check, in what order, and what "fixed" looks like. Where a step is destructive it says so.

Anything not written down here is not a procedure, it is a memory.

---

## 1. Verification SLA

**The promise.** A verification request gets a decision within 48 hours. The queue at
`/admin/verification` shows waiting time per request and colours anything past target.

**Why it matters more than it looks.** A scholar cannot offer any service involving minors until a
person has checked their documents (PRD TS-2, enforced in `search_scholars()`). A slow queue is not
an internal inconvenience — it is supply that cannot be listed and families who cannot find a tutor.

**Daily**

1. Open `/admin/verification`. The header states queue depth and how many have breached 48h.
2. Work oldest first. `info_requested` items are waiting on the scholar, not on us — they do not
   count against the SLA.
3. Below the live queue, check **Verification documents expiring**. Anything marked _lapsed_ has
   already lost its badge automatically; reach out before that happens where you can.

**Deciding.** One screen, `/admin/verification/[id]`. Approve, reject with a reason code, or request
more information. Rejection reasons are a closed list on purpose — free text cannot be measured and,
at volume, is unkind.

**Never** approve your own account or an account belonging to someone you know personally. Hand it to
another reviewer. `decide_verification()` records the actor on every decision.

---

## 2. Moderation and safeguarding escalation

**Two queues, not one.** Ordinary moderation (spam, a rude review, a wrong listing) is routine work.
Anything touching the safety of a child or a vulnerable adult is not, and must leave the queue
immediately.

### Ordinary

1. `/admin/reports`, oldest first.
2. Actions: hide the content, suspend the account, or dismiss with a reason.
3. `resolve_report()` records who acted and why. Dismissals are recorded as deliberately as actions.

### Safeguarding — escalate

**Immediately, in this order:**

1. **If a child may be in immediate danger, tell the reporter to call 112 (police) or 1098
   (Childline India) now.** Noor cannot act at that speed and must not imply otherwise.
2. Suspend the account: the Suspend control on `/admin/users`, which calls `suspend_user()`. One
   transaction: it flags the profile, unlists the listing, deletes their GoTrue sessions — so their
   current access token stops working, not just the next refresh — and writes the audit row. Do this
   _before_ investigating. A wrongly suspended listing costs a week; the other error does not have an
   upper bound. (Note the ≤1h raw-API residual in `09-auth-flow.md` §8: it does not affect anything
   the subject can reach through Noor, but it means "signed out everywhere" is true of the product and
   not quite true of the database.)
3. Notify the named safeguarding lead by phone, not email.
4. Preserve everything. **Do not delete anything**, including at the subject's request — see §4.
5. Write a timeline: what was reported, when, by whom, what was done, who was told. `/admin/audit`
   is where the platform's half of that timeline already exists — filter by `subject` = Account and
   paste the subject's id, or by an action prefix such as `user` or `verification`. Note that the
   trail's own rows for **safeguarding reports are visible to `admin` only**: a moderator's view
   omits them, the same partition as the reports queue, enforced in `read_audit_log()` rather than
   by hiding a link. If a moderator tells you the trail is empty for a report, that is the partition
   working, not a missing record.

**Do not** contact the subject of a safeguarding report to "get their side" before the lead has been
briefed. That is how evidence disappears.

---

## 3. Incident response

**Severities**

| level | meaning                            | example                                                        |
| ----- | ---------------------------------- | -------------------------------------------------------------- |
| SEV1  | data exposure, or the site is down | contact details readable without a booking; 5xx on every route |
| SEV2  | a core journey is broken           | nobody can sign in; enquiries fail                             |
| SEV3  | degraded but usable                | search slow; a section not rendering                           |

### First five minutes (any severity)

```bash
curl -sS https://<site>/api/health      # {"status":"ok"} or {"status":"degraded"}
```

- `degraded` → the app is up, Postgres is not. Check the Supabase project status first.
- No response at all → check the Vercel deployment. **A failed boot is deliberate**: the
  environment check in `src/instrumentation.ts` refuses to start on a misconfiguration, and Vercel
  keeps the previous deployment serving. Read the build log for `[env] Environment is not fit to
serve` — it names every problem at once.

### SEV1: suspected data exposure

1. **Do not deploy a fix first.** Establish what was reachable and by whom.
2. The database is the boundary. Reproduce as an anonymous caller:
   ```bash
   pnpm exec supabase test db      # RLS coverage, grants, contact gating, ranking neutrality
   ```
   If `rls_coverage` or `trust_rail` fails, the exposure is real and systemic.
3. Check the audit trail for the window. `/admin/audit` is the readable surface (filter by action
   prefix or subject); it deliberately **omits `ip` and `user_agent`**, which are columns on
   `audit_log` and are not in `read_audit_log()`'s return type. An exposure investigation needs the
   address, so read those two columns from the database directly with the service role —
   `select created_at, actor_id, action, ip, user_agent from audit_log where created_at between …`.
   That is the only path to them, on purpose (`docs/04-data-model.md` §17).
4. Fix, deploy, then re-run the suite before declaring it closed.
5. Under the DPDP Act, a personal-data breach is reportable. That decision is not the on-call
   engineer's to make alone — escalate.

### Rollback

Vercel: promote the previous deployment. Instant, and safe for anything that did not change the
database.

**A migration is not covered by that.** The code rolls back; the schema does not. If a migration is
implicated, see §4.

---

## 4. Backup and restore

### What is backed up

Supabase takes automated daily backups with point-in-time recovery on paid plans. **PITR must be
confirmed as enabled before launch** — the default retention on a new project is not enough for a
weekend incident.

### Taking one by hand

```bash
docker exec supabase_db_Noor pg_dump -U postgres -d postgres \
  --clean --if-exists --schema=public --schema=auth --schema=storage > backup.sql
```

`auth` and `storage` are included deliberately. A dump of `public` alone restores a database in which
every profile references a user that no longer exists.

### Restoring — **destructive**

```bash
docker cp backup.sql supabase_db_Noor:/tmp/backup.sql
docker exec supabase_db_Noor psql -U postgres -d postgres -q -f /tmp/backup.sql
```

### Verifying a restore

Row counts are not a verification. What restores badly is everything _around_ the rows — functions,
RLS policies, grants. Check those:

```bash
pnpm exec supabase test db          # must be 117/117
curl -sS http://localhost:3002/api/health
curl -sS http://localhost:3002/scholars | grep -o '[0-9]* scholars'
```

A restore that returns rows but drops a `GRANT` produces `permission denied` for every visitor; one
that drops an RLS policy produces the opposite, and worse.

### Drill performed

Run on the local stack during M8, end to end:

| step                                           | result                                                   |
| ---------------------------------------------- | -------------------------------------------------------- |
| `pg_dump` of `public`, `auth`, `storage`       | 397 KB, no stderr                                        |
| simulated loss (`delete from public.scholars`) | 8 → 0 rows                                               |
| restore from the dump                          | **0 errors**                                             |
| row counts vs baseline                         | identical (8 scholars / 8 profiles / 8 auth users)       |
| pgTAP after restore                            | **117/117 pass** — functions, policies and grants intact |
| app after restore                              | `/scholars` renders 8, `/api/health` ok                  |

Re-run this drill against **staging** before launch, and again whenever a migration changes an
extension, a function signature, or a grant.

---

## 5. Scheduled maintenance

`/api/cron/maintenance` runs daily at 02:00 (`vercel.json`). It expires stale enquiries, warns about
documents nearing expiry, and downgrades badges whose documents have lapsed.

It **fails closed**: without `CRON_SECRET` it returns 503 rather than running privileged jobs
unauthenticated. If badges are not expiring, check that first — the boot log warns about it.

```bash
curl -sS -H "Authorization: Bearer $CRON_SECRET" https://<site>/api/cron/maintenance
# {"bookingsExpired":n,"documentsWarned":n,"verificationsExpired":n}
```

Safe to run by hand and safe to run twice: every job is idempotent, and pgTAP asserts that.

### Saved-search alerts

`/api/cron/saved-searches` runs daily at 03:00. For every saved search with alerts on, it runs the
search exactly as `/scholars` does, sorted by most recently published, and notifies the owner about
matching scholars published since the search's watermark (`last_notified_at`, else `created_at`). The
watermark moves to the run's **start**, so a run can be repeated without announcing anyone twice.
Same `CRON_SECRET` guard, failing closed.

```bash
curl -sS -H "Authorization: Bearer $CRON_SECRET" https://<site>/api/cron/saved-searches
# {"checked":n,"notified":n,"errors":[]}
```

A seeker who says they were never told: check `notify` on their row, then `last_notified_at`, then
whether the scholar's `published_at` is actually after it — a scholar re-listed after an unlisting
keeps their original `published_at` and is, correctly, not "new".

### Email specifically

`/api/cron/email` drains the outbox every five minutes on Vercel Pro; `vercel.json` is set to daily (04:00) because Hobby rejects sub-daily crons — restore `*/5 * * * *` on upgrade. Unlike everything else in this codebase it
**fails open**: without `RESEND_API_KEY` the app works and outbox rows are marked `failed` with that
reason. In-app notifications are the primary channel and email is the courtesy.

```sql
-- Is anything stuck?
select status, count(*), max(attempts) from public.email_outbox group by status;

-- Why did the recent failures fail?
select id, kind, attempts, last_error, send_after
  from public.email_outbox where status = 'failed'
 order by id desc limit 20;
```

| symptom                                            | likely cause                                                                       |
| -------------------------------------------------- | ---------------------------------------------------------------------------------- |
| everything `failed`, `last_error` mentions the key | `RESEND_API_KEY` unset — the boot log warns                                        |
| `failed` with a 4xx and a domain complaint         | sending domain not verified in Resend                                              |
| rows stuck in `sending`                            | a drain died mid-batch. They do **not** self-recover; requeue with the query below |
| `pending` piling up, `send_after` in the future    | backoff after repeated failures. Read `last_error` first                           |

```sql
-- Requeue a batch stranded in `sending` by a crashed drain.
update public.email_outbox
   set status = 'pending', send_after = now()
 where status = 'sending' and attempts < 5;
```

A row abandoned at five attempts is deliberate. Requeue it only once you know why it failed —
retrying a rejected address damages the sending reputation for every other user.

---

## 6. Account deletion requests

Self-service lives at `/dashboard/settings`. For a request that arrives by email:

1. Confirm the requester controls the account — reply to the address on file, do not take the
   sender's word for who they are.
2. `select public.erase_account('<user-id>');` via the service role.
3. The function returns `storage_paths`; delete those objects from the `sanad-documents` bucket. SQL
   cannot do this — the files are not rows.

**Retained regardless of the request**, and stated in the privacy policy:

- reviews they wrote, with the author detached — a scholar's standing rests on them;
- bookings, which are also the counterparty's record;
- **safeguarding reports.** Never erased. See §2.

Erasure is idempotent: running it twice is a no-op and does not write a second audit row.

---

## 7. Pre-launch checklist

Environment (`src/config/env.ts` enforces the first five at boot — a bad deploy will not serve):

- [ ] `NEXT_PUBLIC_SITE_URL` is the real https origin, no trailing path
- [ ] `SUPABASE_SERVICE_ROLE_KEY` is set and is **not** the anon key
- [ ] `RATE_LIMIT_SALT` ≥ 32 characters, freshly generated
- [ ] `TURNSTILE_SECRET_KEY` set — without it every public write is rejected
- [ ] `CRON_SECRET` set — without it nothing expires

Then:

- [ ] Supabase PITR enabled and retention confirmed
- [ ] Restore drill run against staging (§4)
- [ ] `custom_access_token_hook` registered in Supabase Auth — without it **every user is silently
      stamped `seeker`**, with no error anywhere
- [ ] `supabase stop && supabase start` after any `config.toml` change; `db:reset` does not reload it
- [ ] At least two admin accounts. `erase_my_account()` refuses for staff, but a single admin is
      still a single point of failure
- [ ] Safeguarding lead named, reachable by phone, and briefed on §2
- [ ] Safeguarding policy reviewed by a qualified professional — currently **not done**, and flagged
      as such on `/safeguarding`
