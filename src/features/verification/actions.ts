'use server';

import { z } from 'zod';

import { createAction } from '@/lib/actions/create-action';
import { invalidateScholar } from '@/lib/cache/scholar-tags';
import { fail, ok } from '@/lib/actions/errors';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

const decideSchema = z.object({
  requestId: z.string().uuid(),
  decision: z.enum(['approve', 'reject', 'request_info']),
  reason: z.string().trim().max(1000).optional(),
  reasonCode: z
    .enum([
      'illegible',
      'name_mismatch',
      'expired',
      'unverifiable_institution',
      'suspected_forgery',
    ])
    .optional(),
  notes: z.string().trim().max(2000).optional(),
});

/**
 * Submit documents for review.
 *
 * The "one open request per scholar" rule is a database EXCLUDE constraint
 * (migration 0003), not a check here — so a scholar cannot flood the queue by
 * racing two tabs.
 */
// `<undefined, …>` explicitly: with `schema` omitted there is nothing for `S` to
// infer from, so it widens to the constraint and `Input<S>` collapses to `any` —
// which makes an argument mandatory on an action that takes none. Naming it
// `undefined` gives the caller the `(input: void)` signature it should have had,
// so `submitVerification()` typechecks.
export const submitVerification = createAction<undefined, { requestId: string }>(
  {
    name: 'verification.submit',
    auth: 'scholar',
    // Filed against the request, so it lands in the teacher's History beside the
    // decision `decide_verification()` files against the same id.
    audit: { subject: (_input, data) => ({ type: 'verification_request', id: data.requestId }) },
  },
  async (ctx) => {
    const supabase = await createClient();

    const { data: documents } = await supabase
      .from('documents')
      .select('id')
      .eq('owner_id', ctx.userId!);

    if (!documents || documents.length === 0) {
      return fail('VALIDATION', 'Upload at least one certificate before submitting.');
    }

    const { data: request, error } = await supabase
      .from('verification_requests')
      .insert({ scholar_id: ctx.userId!, requested_level: 'document_verified' })
      .select('id')
      .single();

    if (error) {
      // 23P01 is the EXCLUDE constraint: a request is already open.
      if (error.code === '23P01') {
        return fail('CONFLICT', 'You already have a request under review. We will be in touch.');
      }
      console.error('[verification.submit]', error.message);
      return fail('INTERNAL', 'Could not submit for verification.');
    }

    await supabase
      .from('verification_request_documents')
      .insert(documents.map((d) => ({ request_id: request.id, document_id: d.id })));

    return ok({ requestId: request.id });
  },
);

export const withdrawVerification = createAction(
  {
    name: 'verification.withdraw',
    schema: z.object({ requestId: z.string().uuid() }),
    auth: 'scholar',
    audit: { subject: (input) => ({ type: 'verification_request', id: input.requestId }) },
  },
  async (ctx, input) => {
    const supabase = await createClient();
    const { error } = await supabase
      .from('verification_requests')
      .update({ status: 'withdrawn' })
      .eq('id', input.requestId)
      .eq('scholar_id', ctx.userId!);

    if (error) return fail('INTERNAL', 'Could not withdraw that request.');
    return ok({ withdrawn: true });
  },
);

/**
 * Staff decision.
 *
 * All of it — decision, level change, audit row — happens inside
 * `decide_verification()` so the three cannot come apart. Self-approval is
 * blocked inside that function, not here, because the UI is not what an
 * attacker would use.
 */
// `audit: false`: `decide_verification()` writes `verification.<decision>` against
// the request — with the scholar id, status and reason code — in the same
// transaction as the decision. The subject-less `verification.decide` row this
// used to add on top was a duplicate with less in it.
export const decideVerification = createAction(
  { name: 'verification.decide', schema: decideSchema, auth: 'moderator', audit: false },
  async (ctx, input) => {
    if (input.decision === 'reject' && !input.reasonCode) {
      return fail('VALIDATION', 'A rejection needs a reason code.', {
        reasonCode: ['Choose why this was rejected.'],
      });
    }

    const supabase = await createClient();
    const { data, error } = await supabase.rpc('decide_verification', {
      p_request_id: input.requestId,
      p_decision: input.decision,
      p_reason: input.reason ?? undefined,
      p_reason_code: input.reasonCode ?? undefined,
      p_notes: input.notes ?? undefined,
    });

    if (error) {
      if (error.message.includes('own verification')) {
        return fail('FORBIDDEN', 'You cannot decide your own verification.');
      }
      if (error.message.includes('already been decided')) {
        return fail('CONFLICT', 'Someone else has already decided this request.');
      }
      console.error('[verification.decide]', error.message);
      return fail('INTERNAL', 'Could not record that decision.');
    }

    const request = data as unknown as { scholar_id: string; status: string };

    const { data: scholar } = await createAdminClient()
      .from('scholars')
      .select('slug')
      .eq('id', request.scholar_id)
      .maybeSingle();

    const messages: Record<string, { title: string; body: string }> = {
      approved: {
        title: 'You are Sanad Verified',
        body: 'Your certificates were checked and your profile now carries the verified badge.',
      },
      rejected: {
        title: 'We could not verify your documents',
        body: `${input.reason ?? 'Please see the reason on your dashboard.'} You can fix this and submit again.`,
      },
      info_requested: {
        title: 'We need a little more',
        body: input.reason ?? 'Please check your dashboard for what we need.',
      },
    };

    const message = messages[request.status];
    if (message) {
      await createAdminClient().from('notifications').insert({
        user_id: request.scholar_id,
        kind: 'verification',
        title: message.title,
        body: message.body,
        url: '/dashboard',
      });
    }

    // The badge is on the profile (`scholar:<slug>`) and on every card that lists
    // the scholar (`scholars`) — both through the one shared helper.
    invalidateScholar({ scholarId: request.scholar_id, slug: scholar?.slug ?? null });

    return ok({ status: request.status });
  },
);

/**
 * A short-lived signed URL for one document.
 *
 * 60 seconds, and only for the owner or staff. The bucket is private, so this
 * is the only way to see the file (PRD TS-6).
 */
export const getDocumentUrl = createAction(
  {
    name: 'verification.documentUrl',
    schema: z.object({ documentId: z.string().uuid() }),
    auth: 'authenticated',
  },
  async (ctx, input) => {
    const supabase = await createClient();

    // RLS on `documents` already limits this to owner-or-staff; if the row is
    // invisible, so is the file.
    const { data: doc } = await supabase
      .from('documents')
      .select('storage_path')
      .eq('id', input.documentId)
      .maybeSingle();

    if (!doc) return fail('NOT_FOUND', 'That document is not available.');

    const { data, error } = await createAdminClient()
      .storage.from('sanad-documents')
      .createSignedUrl(doc.storage_path, 60);

    if (error || !data) {
      console.error('[verification.documentUrl]', error?.message);
      return fail('INTERNAL', 'Could not open that document.');
    }

    // Access to a private document is worth recording even when it is routine.
    await createAdminClient().from('audit_log').insert({
      actor_id: ctx.userId,
      action: 'document.view',
      subject_type: 'document',
      subject_id: input.documentId,
    });

    return ok({ url: data.signedUrl });
  },
);
