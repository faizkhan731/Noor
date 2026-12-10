'use server';

import { createAction } from '@/lib/actions/create-action';
import { fail, ok } from '@/lib/actions/errors';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import {
  applicationDecisionSchema,
  applicationSchema,
  requestSchema,
  requestStatusSchema,
  updateRequestSchema,
  withdrawApplicationSchema,
  type RequestInput,
} from './schemas';

/** Major units on the wire, minor units in the database (docs/04 §0.6). */
const toMinor = (major: number | null | undefined): number | null =>
  major === null || major === undefined ? null : Math.round(major * 100);

/**
 * Resolve service slugs to ids.
 *
 * A slug that is not in the catalogue is dropped rather than rejected: the
 * catalogue can change under a form that is already open, and losing one tick
 * box is a better outcome than losing the whole request. Zero survivors *is*
 * rejected, because a request that asks for nothing cannot be matched.
 */
async function serviceIdsFor(slugs: string[]): Promise<number[]> {
  const { data } = await createAdminClient().from('services').select('id, slug').in('slug', slugs);
  return (data ?? []).map((s) => s.id);
}

function rowFor(input: RequestInput, seekerId: string, cityRow: LocationRow) {
  return {
    seeker_id: seekerId,
    title: input.title,
    audience: input.audience,
    mode: input.mode,
    times: input.times,
    learner_count: input.learnerCount ?? null,
    learner_gender: input.learnerGender ?? null,
    city_id: input.cityId ?? null,
    state_id: cityRow?.state_id ?? null,
    country_id: cityRow?.country_id ?? null,
    budget_min_minor: toMinor(input.budgetMin),
    budget_max_minor: toMinor(input.budgetMax),
    budget_period: input.budgetPeriod,
    notes: input.notes ?? null,
  };
}

type LocationRow = { state_id: number; country_id: number } | null;

/** State and country are derived from the city, never taken from the client. */
async function locationFor(cityId: number | null | undefined): Promise<LocationRow> {
  if (!cityId) return null;
  const { data } = await createAdminClient()
    .from('cities')
    .select('state_id, country_id')
    .eq('id', cityId)
    .maybeSingle();
  return data ?? null;
}

/**
 * Post a request.
 *
 * Written as `paused`, then given its services, then flipped to `open`. That
 * order is not incidental: `notify_matching_scholars()` fires on the transition
 * into `open` and matches on `request_services`, so opening before the services
 * exist would notify nobody and the request would sit unseen. See migration
 * 0032.
 */
export const createRequest = createAction(
  {
    name: 'request.create',
    schema: requestSchema,
    auth: 'authenticated',
    rateLimit: { bucket: 'request:create', limit: 6, windowSec: 24 * 60 * 60 },
    audit: true,
  },
  async (ctx, input) => {
    const supabase = await createClient();
    const serviceIds = await serviceIdsFor(input.needs);

    if (serviceIds.length === 0) {
      return fail('VALIDATION', 'Please choose what you need.', {
        needs: ['None of those are available right now.'],
      });
    }

    const { data: created, error } = await supabase
      .from('requests')
      // `seeker_id` comes from the verified session, never from input — and RLS
      // would reject it anyway, which is the point of having both.
      .insert({ ...rowFor(input, ctx.userId!, await locationFor(input.cityId)), status: 'paused' })
      .select('id')
      .single();

    if (error || !created) {
      console.error('[request.create]', error?.message);
      return fail('INTERNAL', 'Could not post your request. Please try again.');
    }

    const { error: servicesError } = await supabase
      .from('request_services')
      .insert(serviceIds.map((id) => ({ request_id: created.id, service_id: id })));

    if (servicesError) {
      console.error('[request.create] services', servicesError.message);
      return fail('INTERNAL', 'Could not save what you need. Please try again.');
    }

    const { error: openError } = await supabase
      .from('requests')
      .update({ status: 'open' })
      .eq('id', created.id);

    if (openError) {
      console.error('[request.create] open', openError.message);
      // The request exists but is paused. Say so rather than claiming success:
      // the seeker can publish it from their list, and a silent half-success
      // here would read as "nobody replied" for a fortnight.
      return fail(
        'INTERNAL',
        'Your request was saved but could not be published. Open it from My requests to publish.',
      );
    }

    return ok({ id: created.id });
  },
);

export const updateRequest = createAction(
  {
    name: 'request.update',
    schema: updateRequestSchema,
    auth: 'authenticated',
    rateLimit: { bucket: 'request:update', limit: 30, windowSec: 60 * 60 },
  },
  async (ctx, input) => {
    const supabase = await createClient();
    const serviceIds = await serviceIdsFor(input.patch.needs);

    if (serviceIds.length === 0) {
      return fail('VALIDATION', 'Please choose what you need.', {
        needs: ['None of those are available right now.'],
      });
    }

    const { error } = await supabase
      .from('requests')
      .update(rowFor(input.patch, ctx.userId!, await locationFor(input.patch.cityId)))
      .eq('id', input.id);

    if (error) {
      console.error('[request.update]', error.message);
      return fail('INTERNAL', 'Could not save your changes.');
    }

    // Replace rather than diff: the set is at most six rows, and a diff here
    // would be more code with more ways to leave a stale service attached.
    await supabase.from('request_services').delete().eq('request_id', input.id);
    await supabase
      .from('request_services')
      .insert(serviceIds.map((id) => ({ request_id: input.id, service_id: id })));

    return ok({ id: input.id });
  },
);

export const setRequestStatus = createAction(
  {
    name: 'request.setStatus',
    schema: requestStatusSchema,
    auth: 'authenticated',
    rateLimit: { bucket: 'request:status', limit: 40, windowSec: 60 * 60 },
  },
  async (_ctx, input) => {
    const supabase = await createClient();
    const { error } = await supabase
      .from('requests')
      .update({
        status: input.status,
        fulfilled_at: input.status === 'fulfilled' ? new Date().toISOString() : null,
      })
      .eq('id', input.id);

    if (error) {
      console.error('[request.setStatus]', error.message);
      return fail('INTERNAL', 'Could not update that request.');
    }
    return ok({ status: input.status });
  },
);

/**
 * Apply to a request.
 *
 * Almost nothing is checked here, deliberately. The safeguarding rule, the
 * "request is still open" rule, the one-per-scholar rule and the redaction of
 * the pitch are all triggers and constraints in migration 0032, so they hold for
 * a direct PostgREST call too. This layer exists to turn their SQLSTATEs into
 * sentences a person can act on.
 */
export const applyToRequest = createAction(
  {
    name: 'request.apply',
    schema: applicationSchema,
    auth: 'scholar',
    rateLimit: { bucket: 'request:apply', limit: 20, windowSec: 24 * 60 * 60 },
    audit: true,
  },
  async (ctx, input) => {
    const supabase = await createClient();

    const { data, error } = await supabase
      .from('request_applications')
      .insert({
        request_id: input.requestId,
        scholar_id: ctx.userId!,
        pitch: input.pitch,
        quoted_amount_minor: toMinor(input.quotedAmount),
        quoted_period: input.quotedPeriod ?? null,
      })
      .select('id, pitch, pitch_redacted')
      .single();

    if (error) {
      // 23505 — the unique index on (request_id, scholar_id).
      if (error.code === '23505') {
        return fail('CONFLICT', 'You have already replied to this request.');
      }
      // 42501 — the safeguarding trigger. Its message is written to be shown.
      if (error.code === '42501') {
        return fail(
          'FORBIDDEN',
          'Requests for children are open to Sanad-verified teachers only. Submit your certificates to unlock them.',
        );
      }
      // 23514 — the request closed between the page rendering and the submit.
      if (error.code === '23514') {
        return fail('CONFLICT', 'That request is no longer open.');
      }
      console.error('[request.apply]', error.message);
      return fail('INTERNAL', 'Could not send your reply. Please try again.');
    }

    return ok({
      id: data.id,
      // Reported back so the scholar is told their number was removed, rather
      // than discovering it later from a confused reply.
      redacted: data.pitch_redacted,
    });
  },
);

/**
 * How long a decision stays revisable without a second notification. Matches
 * the email drain's cadence closely enough (every 5 minutes, `vercel.json`) that
 * a quick Shortlist → Undo usually never leaves the building at all.
 */
const DECISION_COALESCE_MS = 10 * 60 * 1000;

type DecisionStatus = 'sent' | 'shortlisted' | 'declined' | 'withdrawn';

export const decideApplication = createAction(
  {
    name: 'request.decide',
    schema: applicationDecisionSchema,
    auth: 'authenticated',
    rateLimit: { bucket: 'request:decide', limit: 60, windowSec: 60 * 60 },
    audit: true,
  },
  async (_ctx, input) => {
    const supabase = await createClient();

    // The status before this decision, so a toggle back can be recognised.
    const { data: before } = await supabase
      .from('request_applications')
      .select('status')
      .eq('id', input.id)
      .maybeSingle();

    const { data, error } = await supabase
      .from('request_applications')
      .update({ status: input.status })
      .eq('id', input.id)
      .select('scholar_id, request_id, requests(title)')
      .single();

    if (error) {
      if (error.code === '42501') {
        return fail('FORBIDDEN', 'You cannot change that application.');
      }
      console.error('[request.decide]', error.message);
      return fail('INTERNAL', 'Could not update that reply.');
    }

    // Re-asserting the current state is not news.
    if (before?.status === input.status) return ok({ status: input.status });

    await notifyDecision({
      scholarId: data.scholar_id,
      requestId: data.request_id,
      applicationId: input.id,
      title: data.requests?.title ?? null,
      from: (before?.status ?? 'sent') as DecisionStatus,
      to: input.status,
    });

    return ok({ status: input.status });
  },
);

/**
 * Tell the scholar about a decision — once per *net* change, not once per click.
 *
 * "Shortlist", "Undo", "Reconsider" used to write a notification each, and each
 * queued an email (0025): a seeker thinking out loud sent a scholar three emails
 * in a minute, two of them contradicting the third. The rule now:
 *
 *   - If an earlier decision notification for this application is still
 *     **unread** and its email has **not been sent**, within
 *     `DECISION_COALESCE_MS`, it is revised in place rather than joined by a new
 *     one — so the scholar learns the final state, once.
 *   - If that revision returns the application to the state it was in *before*
 *     that notification, nothing net happened, and the notification is deleted
 *     (its pending email goes with it — `email_outbox.notification_id` cascades).
 *   - Otherwise — the scholar has read it, or the email already left — a new
 *     notification is written, because the scholar now holds a statement that
 *     is no longer true and deserves the correction.
 *
 * Undo (`to: 'sent'`) follows the same rule: inside the window it simply deletes
 * the unread "You were shortlisted", because nothing net happened; after the
 * scholar has read it, they get a correction, never a "Not selected".
 *
 * Told either way otherwise: "Not selected" is a worse thing to learn from
 * silence than from a notification. Admin client throughout: the recipient is
 * not the caller, and `notifications` is not writable by users at all.
 */
async function notifyDecision(d: {
  scholarId: string;
  requestId: string;
  applicationId: string;
  title: string | null;
  from: DecisionStatus;
  to: 'sent' | 'shortlisted' | 'declined';
}) {
  const admin = createAdminClient();
  const subject = d.title ?? 'a request';
  const copy = {
    sent: {
      title: 'No longer shortlisted',
      body: `Your reply to “${subject}” is still under consideration, but no longer shortlisted.`,
    },
    shortlisted: {
      title: 'You were shortlisted',
      body: `Your reply to “${subject}” was shortlisted.`,
    },
    declined: {
      title: 'Not selected this time',
      body: `Your reply to “${subject}” was not taken forward.`,
    },
  }[d.to];

  try {
    const since = new Date(Date.now() - DECISION_COALESCE_MS).toISOString();
    const { data: recent } = await admin
      .from('notifications')
      .select('id, data, email_outbox(status)')
      .eq('user_id', d.scholarId)
      .eq('kind', 'booking_update')
      .eq('data->>applicationId', d.applicationId)
      .eq('data->>decision', 'true')
      .is('read_at', null)
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const emailLeft = (recent?.email_outbox ?? []).some((o) => o.status !== 'pending');

    if (recent && !emailLeft) {
      const origin = (recent.data as { from?: DecisionStatus } | null)?.from ?? 'sent';
      if (origin === d.to) {
        await admin.from('notifications').delete().eq('id', recent.id);
        return;
      }
      await admin
        .from('notifications')
        .update({
          title: copy.title,
          body: copy.body,
          data: { ...(recent.data as object), status: d.to },
        })
        .eq('id', recent.id);
      // The queued email copies title and body at insert time; keep it truthful.
      await admin
        .from('email_outbox')
        .update({ subject: copy.title, body: copy.body })
        .eq('notification_id', recent.id)
        .eq('status', 'pending');
      return;
    }

    await admin.from('notifications').insert({
      user_id: d.scholarId,
      kind: 'booking_update',
      title: copy.title,
      body: copy.body,
      url: '/dashboard/applications',
      data: {
        requestId: d.requestId,
        applicationId: d.applicationId,
        decision: true,
        from: d.from,
        status: d.to,
      },
    });
  } catch (err) {
    // A missed notification must not fail the decision itself.
    console.error('[request.decide] notify', err);
  }
}

export const withdrawApplication = createAction(
  {
    name: 'request.withdraw',
    schema: withdrawApplicationSchema,
    auth: 'scholar',
    rateLimit: { bucket: 'request:withdraw', limit: 20, windowSec: 24 * 60 * 60 },
  },
  async (_ctx, input) => {
    const supabase = await createClient();
    const { error } = await supabase
      .from('request_applications')
      .update({ status: 'withdrawn' })
      .eq('id', input.id);

    if (error) {
      console.error('[request.withdraw]', error.message);
      return fail('INTERNAL', 'Could not withdraw that reply.');
    }
    return ok({ withdrawn: true });
  },
);
