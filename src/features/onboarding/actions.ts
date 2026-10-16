'use server';

import { updateTag } from 'next/cache';
import { createAction } from '@/lib/actions/create-action';
import { fail, ok } from '@/lib/actions/errors';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import {
  availabilityStepSchema,
  bioStepSchema,
  credentialsStepSchema,
  documentSchema,
  expertiseStepSchema,
  identityStepSchema,
  locationStepSchema,
  publishSchema,
  seekerProfileSchema,
  servicesStepSchema,
} from './schemas';

/**
 * Major units in the form, minor units in the database.
 *
 * `Math.round` matters: 999.99 × 100 is 99998.99999999999 in IEEE-754, and
 * truncating would quietly lose a paisa on a scholar's rate.
 */
const toMinor = (major: number | null | undefined): number | null =>
  major === null || major === undefined ? null : Math.round(major * 100);

/**
 * Invalidate every cached surface that mentions this scholar.
 *
 * `updateTag`'s read-your-writes guarantee is gone with Cache Components
 * (ADR-003), so this is `revalidateTag`. The practical difference: a scholar who
 * has just saved their bio may see the previous version for one render rather
 * than the new one immediately. Acceptable, and honest to state — the
 * alternative was a form that could not be submitted at all.
 */
function purgeScholar(slug: string | null) {
  if (slug) updateTag(`scholar:${slug}`);
  updateTag('scholars');
  updateTag('featured');
}

/**
 * Ensure the draft row exists.
 *
 * Called by every step rather than only at step one, because a scholar can deep
 * link straight to `/onboarding/scholar/services` and the row must be there.
 *
 * The row starts with an **opaque** slug, and the readable one is derived only
 * from a name the scholar actually typed — by `refresh_draft_slug()` after the
 * identity step saves. This used to mint the slug here, from whatever
 * `profiles.full_name` held at the time — and before the identity step had
 * written anything, that was the signup default: the email local part, or for
 * a phone signup the phone number itself. Saving step one called this *before*
 * writing the typed name, so every new scholar's public URL was
 * `/scholars/<their-email-or-number>` (PRD TS-1). Migration 0041 also guards
 * it in the database, so no writer can reintroduce it.
 */
async function ensureDraft(userId: string): Promise<{ id: string; slug: string } | null> {
  const supabase = await createClient();

  const { data: existing } = await supabase
    .from('scholars')
    .select('id, slug')
    .eq('id', userId)
    .maybeSingle();

  if (existing) return existing;

  // An empty name slugifies to nothing, so the function returns an opaque
  // `scholar-xxxxxxxx` — unique, and carrying nothing about the person.
  const { data: slug } = await createAdminClient().rpc('generate_scholar_slug', {
    p_full_name: '',
  });
  if (!slug) {
    console.error('[onboarding.ensureDraft] could not reserve a slug');
    return null;
  }

  const { data: created, error } = await supabase
    .from('scholars')
    .insert({ id: userId, slug, status: 'draft' })
    .select('id, slug')
    .single();

  if (error) {
    console.error('[onboarding.ensureDraft]', error.message);
    return null;
  }

  // A name may already exist (Google supplies one, and a scholar may have saved
  // step one before the row was created by another step) — derive from it now
  // rather than leaving the opaque slug until the next identity save.
  return { id: created.id, slug: (await refreshDraftSlug()) ?? created.slug };
}

/**
 * Re-derive the slug from the saved name, while the profile is a draft that has
 * never been published. A no-op afterwards — a published URL is somebody's
 * bookmark. The rules (and the contact-detail guard) live in the database.
 */
async function refreshDraftSlug(): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('refresh_draft_slug');
  if (error) {
    console.error('[onboarding.refreshDraftSlug]', error.message);
    return null;
  }
  return data;
}

const scholarAction = { auth: 'scholar' as const };

// ─── Step 1 · Identity ───────────────────────────────────────────────────────
export const saveIdentityStep = createAction(
  { name: 'onboarding.identity', schema: identityStepSchema, ...scholarAction },
  async (ctx, input) => {
    // The name is written FIRST, and only then is the slug derived from it. The
    // other order minted the public slug from the signup default — the email
    // local part or the phone number — before the typed name existed.
    const supabase = await createClient();
    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: input.fullName,
        // Private, and staying that way: `profiles` is readable only by its owner
        // and by staff, and no public function returns either of these
        // (migration 0033).
        phone: input.phone ?? null,
        address_line: input.addressLine ?? null,
        gender: input.gender ?? null,
        marital_status: input.maritalStatus ?? null,
        date_of_birth: input.dateOfBirth ?? null,
        avatar_url: input.avatarUrl ?? null,
      })
      .eq('id', ctx.userId!);

    if (error) return fail('INTERNAL', 'Could not save. Please try again.');

    const draft = await ensureDraft(ctx.userId!);
    if (!draft) return fail('INTERNAL', 'Could not start your profile. Please try again.');

    // A renamed draft gets a slug that matches its new name; once published
    // this returns the existing slug unchanged.
    const slug = (await refreshDraftSlug()) ?? draft.slug;

    // The avatar contributes to completeness, and profiles has no trigger of
    // its own — the score lives on `scholars`.
    await refreshScore(ctx.userId!);
    if (slug !== draft.slug) updateTag(`scholar:${draft.slug}`);
    purgeScholar(slug);
    return ok(await scoreOf(ctx.userId!));
  },
);

// ─── Step 2 · Credentials ────────────────────────────────────────────────────
export const saveCredentialsStep = createAction(
  { name: 'onboarding.credentials', schema: credentialsStepSchema, ...scholarAction },
  async (ctx, input) => {
    const draft = await ensureDraft(ctx.userId!);
    if (!draft) return fail('INTERNAL', 'Could not start your profile.');

    const supabase = await createClient();

    await supabase
      .from('scholars')
      .update({
        years_experience: input.yearsExperience ?? null,
        highest_qualification: input.highestQualification ?? null,
      })
      .eq('id', ctx.userId!);

    // Replace-in-full rather than diffing. The sets are tiny, and a diff that
    // gets an edge case wrong leaves a scholar with a title they removed.
    await supabase.from('scholar_titles').delete().eq('scholar_id', ctx.userId!);
    if (input.titles.length > 0) {
      await supabase
        .from('scholar_titles')
        .insert(input.titles.map((title) => ({ scholar_id: ctx.userId!, title })));
    }

    await supabase.from('scholar_institutions').delete().eq('scholar_id', ctx.userId!);
    if (input.institutions.length > 0) {
      await supabase.from('scholar_institutions').insert(
        input.institutions.map((i) => ({
          scholar_id: ctx.userId!,
          institution_name: i.institutionName,
          kind: i.kind ?? null,
          credential: i.credential ?? null,
          from_year: i.fromYear ?? null,
          to_year: i.toYear ?? null,
        })),
      );
    }

    purgeScholar(draft.slug);
    return ok(await scoreOf(ctx.userId!));
  },
);

// ─── Step 3 · Expertise ──────────────────────────────────────────────────────
export const saveExpertiseStep = createAction(
  { name: 'onboarding.expertise', schema: expertiseStepSchema, ...scholarAction },
  async (ctx, input) => {
    const draft = await ensureDraft(ctx.userId!);
    if (!draft) return fail('INTERNAL', 'Could not start your profile.');

    const supabase = await createClient();

    await supabase
      .from('scholars')
      .update({ maslak: input.maslak ?? null, fiqh_madhhab: input.madhhab ?? null })
      .eq('id', ctx.userId!);

    const { data: languages } = await supabase
      .from('languages')
      .select('id, code')
      .in('code', input.languages.length > 0 ? input.languages : ['__none__']);

    await supabase.from('scholar_languages').delete().eq('scholar_id', ctx.userId!);
    if (languages && languages.length > 0) {
      await supabase.from('scholar_languages').insert(
        languages.map((l) => ({
          scholar_id: ctx.userId!,
          language_id: l.id,
          level: 'fluent' as const,
        })),
      );
    }

    await supabase.from('scholar_specializations').delete().eq('scholar_id', ctx.userId!);
    if (input.specializations.length > 0) {
      await supabase
        .from('scholar_specializations')
        .insert(input.specializations.map((tag) => ({ scholar_id: ctx.userId!, tag })));
    }

    purgeScholar(draft.slug);
    return ok(await scoreOf(ctx.userId!));
  },
);

// ─── Step 4 · Services ───────────────────────────────────────────────────────
export const saveServicesStep = createAction(
  { name: 'onboarding.services', schema: servicesStepSchema, ...scholarAction },
  async (ctx, input) => {
    const draft = await ensureDraft(ctx.userId!);
    if (!draft) return fail('INTERNAL', 'Could not start your profile.');

    const supabase = await createClient();
    await supabase.from('scholar_services').delete().eq('scholar_id', ctx.userId!);

    if (input.services.length > 0) {
      const { error } = await supabase.from('scholar_services').insert(
        input.services.map((s) => ({
          scholar_id: ctx.userId!,
          service_id: s.serviceId,
          mode: s.mode,
          rate_min_minor: toMinor(s.rateMin),
          rate_max_minor: toMinor(s.rateMax),
          rate_period: s.ratePeriod,
          teaches_gender: s.teachesGender,
        })),
      );
      if (error) {
        // 23514 is the min<=max CHECK; anything else is unexpected.
        if (error.code === '23514') {
          return fail('VALIDATION', 'A maximum rate is lower than its minimum.', {
            services: ['Check that each maximum is at least the minimum.'],
          });
        }
        console.error('[onboarding.services]', error.message);
        return fail('INTERNAL', 'Could not save your services.');
      }
    }

    purgeScholar(draft.slug);
    return ok(await scoreOf(ctx.userId!));
  },
);

// ─── Step 5 · Location ───────────────────────────────────────────────────────
export const saveLocationStep = createAction(
  { name: 'onboarding.location', schema: locationStepSchema, ...scholarAction },
  async (ctx, input) => {
    const draft = await ensureDraft(ctx.userId!);
    if (!draft) return fail('INTERNAL', 'Could not start your profile.');

    if (!input.teachesOnline && !input.teachesOffline) {
      return fail('VALIDATION', 'Choose at least one way of teaching.', {
        teachesOnline: ['Pick online, in person, or both.'],
      });
    }

    const supabase = await createClient();

    // Denormalise state and country from the chosen city so search can filter
    // on them without a join.
    let stateId: number | null = null;
    let countryId: number | null = null;
    if (input.cityId) {
      const { data: city } = await supabase
        .from('cities')
        .select('state_id, country_id')
        .eq('id', input.cityId)
        .maybeSingle();
      stateId = city?.state_id ?? null;
      countryId = city?.country_id ?? null;
    }

    const { error } = await supabase
      .from('scholars')
      .update({
        city_id: input.cityId ?? null,
        state_id: stateId,
        country_id: countryId,
        can_relocate: input.canRelocate,
        teaches_online: input.teachesOnline,
        teaches_offline: input.teachesOffline,
        travel_radius_km: input.travelRadiusKm ?? null,
        teaches_gender: input.teachesGender,
        salary_min_minor: toMinor(input.salaryMin),
        salary_max_minor: toMinor(input.salaryMax),
        salary_period: input.salaryPeriod,
      })
      .eq('id', ctx.userId!);

    if (error) {
      if (error.code === '23514') {
        return fail('VALIDATION', 'Your maximum rate is lower than your minimum.', {
          salaryMax: ['Must be at least the minimum.'],
        });
      }
      return fail('INTERNAL', 'Could not save. Please try again.');
    }

    await refreshScore(ctx.userId!);
    purgeScholar(draft.slug);
    updateTag('cities');
    return ok(await scoreOf(ctx.userId!));
  },
);

// ─── Step 6 · Availability ───────────────────────────────────────────────────
export const saveAvailabilityStep = createAction(
  { name: 'onboarding.availability', schema: availabilityStepSchema, ...scholarAction },
  async (ctx, input) => {
    const draft = await ensureDraft(ctx.userId!);
    if (!draft) return fail('INTERNAL', 'Could not start your profile.');

    const supabase = await createClient();
    await supabase.from('profiles').update({ timezone: input.timezone }).eq('id', ctx.userId!);

    // The coarse buckets and the imamat offer are both public and both
    // filterable, so they live on `scholars` rather than beside the rules.
    await supabase
      .from('scholars')
      .update({ available_times: input.times, does_imamat: input.doesImamat })
      .eq('id', ctx.userId!);

    await supabase.from('availability_rules').delete().eq('scholar_id', ctx.userId!);

    if (input.rules.length > 0) {
      await supabase.from('availability_rules').insert(
        input.rules.map((r) => ({
          scholar_id: ctx.userId!,
          weekday: r.weekday,
          starts_at: `${r.startsAt}:00`,
          ends_at: `${r.endsAt}:00`,
          timezone: input.timezone,
          mode: r.mode,
        })),
      );
    }

    purgeScholar(draft.slug);
    return ok(await scoreOf(ctx.userId!));
  },
);

// ─── Step 8 · Bio ────────────────────────────────────────────────────────────
export const saveBioStep = createAction(
  { name: 'onboarding.bio', schema: bioStepSchema, ...scholarAction },
  async (ctx, input) => {
    const draft = await ensureDraft(ctx.userId!);
    if (!draft) return fail('INTERNAL', 'Could not start your profile.');

    const supabase = await createClient();
    const { error } = await supabase
      .from('scholars')
      .update({
        headline: input.headline ?? null,
        bio: input.bio ?? null,
        video_intro_url: input.videoIntroUrl ?? null,
      })
      .eq('id', ctx.userId!);

    if (error) return fail('INTERNAL', 'Could not save. Please try again.');

    await refreshScore(ctx.userId!);
    purgeScholar(draft.slug);
    return ok(await scoreOf(ctx.userId!));
  },
);

// ─── Step 7 · Documents ──────────────────────────────────────────────────────
/**
 * Records a document **after** the browser has uploaded it straight to the
 * private bucket.
 *
 * The file never passes through our server: storage RLS already restricts
 * writes to `{uid}/…`, so proxying multi-megabyte scans through a server action
 * would add cost and a request-size limit for no security gain. This action
 * re-checks the path prefix anyway, because the row is what grants a reviewer
 * access and it must not be able to point somewhere else.
 */
export const recordDocument = createAction(
  {
    name: 'onboarding.recordDocument',
    schema: documentSchema,
    ...scholarAction,
    rateLimit: 'upload',
  },
  async (ctx, input) => {
    if (!input.storagePath.startsWith(`${ctx.userId}/`)) {
      return fail('FORBIDDEN', 'That upload path is not yours.');
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from('documents')
      .insert({
        owner_id: ctx.userId!,
        kind: input.kind,
        storage_path: input.storagePath,
        file_name: input.fileName ?? null,
        mime_type: input.mimeType ?? null,
        size_bytes: input.sizeBytes,
        issued_by: input.issuedBy ?? null,
        issued_on: input.issuedOn ?? null,
      })
      .select('id')
      .single();

    if (error) {
      console.error('[onboarding.recordDocument]', error.message);
      return fail('INTERNAL', 'Could not record that document.');
    }

    return ok({ id: data.id, ...(await scoreOf(ctx.userId!)) });
  },
);

export const deleteDocument = createAction(
  {
    name: 'onboarding.deleteDocument',
    schema: documentSchema.pick({ storagePath: true }).extend({}),
    ...scholarAction,
  },
  async (ctx, input) => {
    const supabase = await createClient();

    // A document attached to a request under review must not vanish from under
    // the reviewer.
    const { data: doc } = await supabase
      .from('documents')
      .select('id, verification_request_documents(request_id)')
      .eq('storage_path', input.storagePath)
      .eq('owner_id', ctx.userId!)
      .maybeSingle();

    if (!doc) return fail('NOT_FOUND', 'That document is no longer there.');
    if (doc.verification_request_documents.length > 0) {
      return fail(
        'CONFLICT',
        'That document is part of a verification request under review, so it cannot be removed.',
      );
    }

    await supabase.storage.from('sanad-documents').remove([input.storagePath]);
    await supabase.from('documents').delete().eq('id', doc.id).eq('owner_id', ctx.userId!);

    return ok(await scoreOf(ctx.userId!));
  },
);

// ─── Publish / unlist ────────────────────────────────────────────────────────
export const setListed = createAction(
  { name: 'onboarding.setListed', schema: publishSchema, ...scholarAction, audit: true },
  async (ctx, input) => {
    const supabase = await createClient();

    const { data: scholar } = await supabase
      .from('scholars')
      .select('slug, completion_score')
      .eq('id', ctx.userId!)
      .maybeSingle();

    if (!scholar) return fail('NOT_FOUND', 'Your profile has not been started yet.');

    const { error } = await supabase
      .from('scholars')
      .update({ status: input.listed ? 'listed' : 'unlisted' })
      .eq('id', ctx.userId!);

    if (error) {
      // 23514 is the publish-readiness trigger. The UI checks the score too, but
      // the database is what actually decides.
      if (error.code === '23514') {
        return fail(
          'VALIDATION',
          `Your profile is ${scholar.completion_score}% complete. It needs 60% before it can go live.`,
        );
      }
      console.error('[onboarding.setListed]', error.message);
      return fail('INTERNAL', 'Could not update your listing.');
    }

    purgeScholar(scholar.slug);
    updateTag('cities');
    return ok({ listed: input.listed, slug: scholar.slug });
  },
);

// ─── Seeker onboarding ───────────────────────────────────────────────────────
/**
 * The seeker's one screen.
 *
 * `auth: 'authenticated'` rather than a role check: a scholar can also be
 * looking for a teacher for their own children, and gating this on "seeker"
 * would lock them out of their own contact details.
 *
 * State and country are derived from the chosen city rather than taken from the
 * form. Three free-text location fields that can disagree with each other is how
 * a directory ends up with teachers in "Lucknow, Kerala".
 */
export const saveSeekerProfile = createAction(
  {
    name: 'onboarding.seeker',
    schema: seekerProfileSchema,
    auth: 'authenticated',
    rateLimit: { bucket: 'onboarding:seeker', limit: 30, windowSec: 60 * 60 },
  },
  async (ctx, input) => {
    const supabase = await createClient();

    let stateId: number | null = null;
    let countryId: number | null = null;
    if (input.cityId) {
      const { data: city } = await supabase
        .from('cities')
        .select('state_id, country_id')
        .eq('id', input.cityId)
        .maybeSingle();
      stateId = city?.state_id ?? null;
      countryId = city?.country_id ?? null;
    }

    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: input.fullName,
        phone: input.phone ?? null,
        avatar_url: input.avatarUrl ?? null,
        city_id: input.cityId ?? null,
        state_id: stateId,
        country_id: countryId,
        // Marks onboarding done so `resolveDestination` stops routing them back
        // through the role chooser on every sign-in.
        onboarded_at: new Date().toISOString(),
      })
      .eq('id', ctx.userId!);

    if (error) {
      console.error('[onboarding.seeker]', error.message);
      return fail('INTERNAL', 'Could not save your details. Please try again.');
    }

    return ok({ saved: true });
  },
);

// ─── Helpers ─────────────────────────────────────────────────────────────────
async function refreshScore(userId: string) {
  const db = createAdminClient();
  const { data } = await db.rpc('compute_completion_score', { p_scholar_id: userId });
  if (typeof data === 'number') {
    await db.from('scholars').update({ completion_score: data }).eq('id', userId);
  }
}

async function scoreOf(userId: string): Promise<{ completionScore: number }> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('scholars')
    .select('completion_score')
    .eq('id', userId)
    .maybeSingle();
  return { completionScore: data?.completion_score ?? 0 };
}
