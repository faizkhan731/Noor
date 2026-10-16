import 'server-only';

import { headers } from 'next/headers';
import type { User } from '@supabase/supabase-js';
import type { z } from 'zod';

import { getSessionContext } from '@/lib/auth/session';
import type { Role } from '@/lib/auth/redirect';
import { hasAtLeast } from '@/lib/auth/roles';
import { BUCKETS, hashIdentifier, rateLimiter, type BucketName } from '@/lib/rate-limit';
import { retryAfterPhrase } from '@/lib/rate-limit/retry';
import { createAdminClient } from '@/lib/supabase/admin';
import { DEFAULT_MESSAGES, fail, ok, type ActionResult } from './errors';

export type ActionContext = {
  user: User | null;
  userId: string | null;
  role: Role;
  ip: string | null;
  userAgent: string | null;
};

type AuthMode = 'public' | 'authenticated' | Role;

type RateLimitSpec = { bucket: string; limit: number; windowSec: number };

type Input<S> = S extends z.ZodType ? z.infer<S> : void;

/**
 * A limit narrowed to a second dimension.
 *
 * `docs/08-api-design.md` §3 specifies `createBooking` as "5/day/user, **2/day/user
 * → same scholar**" — two limits on one action, the second counted per (user,
 * scholar) pair. The bucket for it (`booking:pair`) had existed in `BUCKETS` and in
 * docs/08 §6 since M3 with **nothing consuming it**, so a seeker could send an
 * unlimited number of enquiries to one scholar as long as they stayed under five a
 * day overall. That is the shape of harassment the cap exists to stop.
 *
 * `scopeBy` receives the action's input **before Zod has run** — the rate limit is
 * stage 1 and validation is stage 5, deliberately, so that a flood of junk is
 * rejected before it costs a round trip. So it must be treated as untrusted: the
 * returned value is coerced to a string, trimmed and truncated, and a missing or
 * unusable value collapses to one shared `unspecified` key rather than being
 * skipped. Skipping would make "omit the field" a way to opt out of the limit.
 */
type ScopedRateLimit<S extends z.ZodType | undefined> = {
  spec: BucketName | RateLimitSpec;
  scopeBy: (input: Input<S>) => string | null | undefined;
};

/** What an audit row is about. `type` is the `audit_log.subject_type` column. */
export type AuditSubject = { type: string; id: string };

/**
 * An audited action that names its subject.
 *
 * `audit: true` writes a row with no subject — "who did what, when". That is
 * enough for housekeeping (`testimonial.upsert`), and it is **not** enough for
 * anything whose subject is partitioned. `read_audit_log()` hides a row from a
 * moderator by joining its subject to the partitioned table (a safeguarding
 * report, a safeguarding contact message); a row with no subject cannot be joined
 * to anything, so it could only be shown to everyone or hidden from everyone. That
 * is how a moderator came to see "Seeker X — moderation.report" and "Admin Y —
 * moderation.resolve" for child-safety reports they could not otherwise know
 * existed (migration 0043).
 *
 * `subject` runs after a successful handler, with the parsed input and the
 * handler's data. Returning `null` writes a subject-less row.
 *
 * And where the handler's own `security definer` function already writes the
 * audit row (`resolve_report`, `suspend_user`, `decide_verification`), the action
 * sets `audit: false`: a second, subject-less copy of the same decision is a
 * duplicate at best and an unpartitioned leak at worst.
 */
export type AuditSpec<S, T> = {
  subject: (input: Input<S>, data: NoInfer<T>) => AuditSubject | null | undefined;
};

type ActionConfig<S extends z.ZodType | undefined, T = unknown> = {
  /** Name used in the audit log and in error telemetry. */
  name: string;
  schema?: S;
  /** Default: 'authenticated'. */
  auth?: AuthMode;
  /**
   * One limit, or several applied in order. Put the coarse limit first: a request
   * that a later rule denies has already been counted against the earlier ones,
   * which is the conservative direction, and it also bounds how many distinct
   * scoped keys one caller can create.
   */
  rateLimit?:
    BucketName | RateLimitSpec | ReadonlyArray<BucketName | RateLimitSpec | ScopedRateLimit<S>>;
  /** Identify the limit by user when signed in, otherwise by hashed IP. */
  rateLimitBy?: 'user' | 'ip';
  /** Required for every `auth: 'public'` write. */
  turnstile?: boolean;
  /** `true` for a subject-less row; an `AuditSpec` to name the subject. See `AuditSpec`. */
  audit?: boolean | AuditSpec<S, T>;
};

/** A named bucket or an inline spec, resolved to the numbers. */
function resolveSpec(value: BucketName | RateLimitSpec): RateLimitSpec {
  return typeof value === 'string' ? BUCKETS[value] : value;
}

/** The identifier suffix for a scoped limit. Untrusted input — see `ScopedRateLimit`. */
function scopeKey<S extends z.ZodType | undefined>(
  rule: ScopedRateLimit<S>,
  input: Input<S>,
): string {
  let raw: unknown;
  try {
    raw = rule.scopeBy(input);
  } catch {
    // A `scopeBy` that throws on malformed input must not take the action with it.
    raw = null;
  }
  if (typeof raw !== 'string' && typeof raw !== 'number') return 'unspecified';
  const trimmed = String(raw).trim();
  // Truncated because it becomes part of a primary key, and normalised so that
  // 'Hafiz-Bilal' and 'hafiz-bilal' cannot be two budgets for the same pair.
  return trimmed.length === 0 ? 'unspecified' : trimmed.toLowerCase().slice(0, 64);
}

/**
 * The single mutation entry point.
 *
 * Order is deliberate — cheapest and most abusable check first, so a flood of
 * junk requests is rejected before it can touch the database or an external
 * service:
 *
 *   rate limit → auth → role → Turnstile → validate → handle → audit
 *
 * `ctx.userId` comes from `getUser()`, which verifies the JWT server-side. A
 * handler must never take an owner id from its own input — and RLS will reject
 * it anyway, which is the point of having both.
 */
export function createAction<S extends z.ZodType | undefined, T>(
  config: ActionConfig<S, T>,
  handler: (ctx: ActionContext, input: Input<S>) => Promise<ActionResult<T> | T>,
): (input: Input<S>) => Promise<ActionResult<T>> {
  const authMode: AuthMode = config.auth ?? 'authenticated';

  return async (input: Input<S>): Promise<ActionResult<T>> => {
    try {
      const hdrs = await headers();
      const forwarded = hdrs.get('x-forwarded-for');
      const ip = forwarded?.split(',')[0]?.trim() ?? hdrs.get('x-real-ip') ?? null;
      const userAgent = hdrs.get('user-agent');

      const session = await getSessionContext();
      const ctx: ActionContext = {
        user: session?.user ?? null,
        userId: session?.user.id ?? null,
        role: session?.role ?? 'seeker',
        ip,
        userAgent,
      };

      // ── 1. Rate limit ──────────────────────────────────────────────────────
      if (config.rateLimit) {
        const rules: ReadonlyArray<BucketName | RateLimitSpec | ScopedRateLimit<S>> = Array.isArray(
          config.rateLimit,
        )
          ? config.rateLimit
          : [config.rateLimit as BucketName | RateLimitSpec];

        const by = config.rateLimitBy ?? (ctx.userId ? 'user' : 'ip');
        const base =
          by === 'user' && ctx.userId
            ? `user:${ctx.userId}`
            : `ip:${hashIdentifier(ip ?? 'unknown')}`;

        for (const rule of rules) {
          const scoped: ScopedRateLimit<S> | null =
            typeof rule === 'object' && 'scopeBy' in rule ? rule : null;
          const spec = resolveSpec(scoped ? scoped.spec : (rule as BucketName | RateLimitSpec));
          // `input`, not the parsed value: validation has not run yet. See the note
          // on `ScopedRateLimit` for why that is deliberate and how it is contained.
          const identifier = scoped ? `${base}:${scopeKey(scoped, input)}` : base;

          const result = await rateLimiter.check(
            spec.bucket,
            identifier,
            spec.limit,
            spec.windowSec,
          );

          if (!result.allowed) {
            // `resetAt` is when a slot actually frees in the rolling window
            // (migration 0047) — hours away for the day-long buckets, so the
            // phrase switches unit rather than saying "about 1,213 minutes".
            return fail(
              'RATE_LIMITED',
              `Too many attempts. Please try again in ${retryAfterPhrase(result.resetAt)}.`,
            );
          }
        }
      }

      // ── 2. Authentication ──────────────────────────────────────────────────
      if (authMode !== 'public' && !ctx.userId) {
        return fail('UNAUTHENTICATED', DEFAULT_MESSAGES.UNAUTHENTICATED);
      }

      // ── 3. Role ────────────────────────────────────────────────────────────
      if (authMode !== 'public' && authMode !== 'authenticated') {
        if (!hasAtLeast(ctx.role, authMode)) {
          return fail('FORBIDDEN', DEFAULT_MESSAGES.FORBIDDEN);
        }
      }

      // ── 4. Bot check ───────────────────────────────────────────────────────
      if (config.turnstile) {
        const { verifyTurnstile } = await import('./turnstile');
        const token =
          input && typeof input === 'object' && 'turnstileToken' in input
            ? (input as { turnstileToken?: string }).turnstileToken
            : undefined;

        if (!(await verifyTurnstile(token, ip ?? undefined))) {
          return fail('BOT_CHECK', DEFAULT_MESSAGES.BOT_CHECK);
        }
      }

      // ── 5. Validate ────────────────────────────────────────────────────────
      let parsed = input;
      if (config.schema) {
        const result = config.schema.safeParse(input);
        if (!result.success) {
          const fields: Record<string, string[]> = {};
          for (const issue of result.error.issues) {
            const key = issue.path.join('.') || '_';
            (fields[key] ??= []).push(issue.message);
          }
          return fail('VALIDATION', DEFAULT_MESSAGES.VALIDATION, fields);
        }
        parsed = result.data as Input<S>;
      }

      // ── 6. Handle ──────────────────────────────────────────────────────────
      const result = await handler(ctx, parsed);
      const wrapped: ActionResult<T> =
        result && typeof result === 'object' && 'ok' in result
          ? (result as ActionResult<T>)
          : ok(result as T);

      // ── 7. Audit ───────────────────────────────────────────────────────────
      if (config.audit && wrapped.ok) {
        try {
          const subject =
            typeof config.audit === 'object' ? config.audit.subject(parsed, wrapped.data) : null;
          await createAdminClient()
            .from('audit_log')
            .insert({
              actor_id: ctx.userId,
              action: config.name,
              subject_type: subject?.type ?? null,
              subject_id: subject?.id ?? null,
              ip: ctx.ip,
              user_agent: ctx.userAgent,
            });
        } catch (err) {
          // An audit failure must not roll back work the user already did.
          console.error(`[audit] failed to record ${config.name}:`, err);
        }
      }

      return wrapped;
    } catch (err) {
      // The message is deliberately generic: internal errors routinely contain
      // table names, constraint names and query fragments.
      console.error(`[action:${config.name}]`, err);
      return fail('INTERNAL', DEFAULT_MESSAGES.INTERNAL);
    }
  };
}
