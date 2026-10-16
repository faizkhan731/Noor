import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Programmatic navigation goes through `shared/navigation/resilient-router.ts`.
 *
 * Rationale, measurements and the conditions for deleting all of this:
 * `docs/adr/005-resilient-client-navigation.md`.
 *
 * Not a style rule. On Next 16.2.12 a navigation started with `router.push`,
 * `router.replace` or `router.refresh` **intermittently never commits**: the RSC
 * response arrives complete, the console stays clean, and the router simply never
 * applies it, so the URL never moves and the page keeps rendering the previous
 * state for ever. Measured on a production build with a 100-iteration probe on
 * `/scholars`, ~10–18% of programmatic pushes stalled; 140 `<Link>` clicks across
 * three variants stalled 0 times.
 *
 * Three defects that shipped as "flakes" were this one bug:
 *
 *   - the discovery filter that does nothing when you tick it,
 *   - PRD TS-1: `acceptBooking` succeeds, the database unlocks contact details,
 *     and the scholar goes on reading "Awaiting reply" with Accept disabled and
 *     no error anywhere,
 *   - the `/admin/audit` link that would not navigate in M9, worked around with
 *     plain anchors without the class being recognised.
 *
 * So this reads the real source tree, in the same spirit as the contrast gate and
 * the `'use server'` export gate: a bare `router.push` reintroduced anywhere in
 * `src/` fails in milliseconds rather than as a one-in-eight production mystery.
 *
 * `<Link>`/`<a>` are unaffected and remain the preferred way to navigate. The
 * exemptions below are the two places a *document* navigation is the intended
 * behaviour, and one component whose outcome is local state rather than a
 * re-render.
 */

const SRC = join(process.cwd(), 'src');

/** The guard itself, which is the one file allowed to call the raw router. */
const GUARD = join('shared', 'navigation', 'resilient-router.ts');

/**
 * `router.refresh()` calls that are deliberately left bare, each with the reason.
 * A new entry here is a decision, not an oversight — which is the point of listing
 * them rather than pattern-matching them away.
 */
const BARE_REFRESH_ALLOWED: Record<string, string> = {
  'features/booking/components/enquiry-form.tsx':
    'the confirmation panel is local state, so the seeker sees the outcome whether or not the router commits',
  'features/auth/components/login-form.tsx':
    'paired with a guarded replace to the role home, which is the recovery',
  'features/auth/components/role-chooser.tsx':
    'paired with a guarded replace to the role home, which is the recovery',
  'features/requests/components/request-form.tsx':
    'paired with a guarded push to the new request, which is the recovery',
  'features/reviews/components/review-form.tsx':
    'paired with a guarded push to the enquiry list, which is the recovery',
  'features/verification/components/decision-panel.tsx':
    'paired with a guarded push back to the queue, which is the recovery',
  'features/scholars/components/save-button.tsx':
    'the back/forward-cache resync only — the saved state may legitimately be unchanged, which the ' +
    'guard would read as a stall and answer with a reload; a stalled resync leaves the button as it ' +
    'was, and the action sets an explicit state rather than toggling, so the next tap is still right',
};

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (path.endsWith('.ts') || path.endsWith('.tsx')) out.push(path);
  }
  return out;
}

/** Strips comments so a mention of `router.push` in prose is not a violation. */
function code(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

type Hit = { file: string; call: string };

function violations(): Hit[] {
  const hits: Hit[] = [];

  for (const file of walk(SRC)) {
    const rel = relative(SRC, file);
    if (rel === GUARD) continue;

    const body = code(readFileSync(file, 'utf8'));
    // The guard's own objects are named `router` / `nav` too, so match on the
    // *hook* a file uses rather than on the receiver: a file that never calls
    // `useRouter()` cannot be holding a raw router.
    if (!/\buseRouter\s*\(/.test(body)) continue;

    for (const method of ['push', 'replace', 'refresh'] as const) {
      // Only `router.<method>` — `nav.push` is the guarded navigator by
      // convention in the mixed files, and is verified below.
      if (!new RegExp(`\\brouter\\.${method}\\s*\\(`).test(body)) continue;
      if (method === 'refresh' && BARE_REFRESH_ALLOWED[rel] !== undefined) continue;
      hits.push({ file: rel, call: `router.${method}` });
    }
  }

  return hits;
}

describe('programmatic navigation is guarded', () => {
  it('no component calls router.push or router.replace directly', () => {
    const bad = violations().filter((h) => h.call !== 'router.refresh');
    expect(
      bad.map((h) => `${h.file} → ${h.call}`),
      'use `useResilientRouter()` from `@/shared/navigation/resilient-router`; a bare ' +
        'router.push silently fails to commit on roughly one attempt in eight',
    ).toEqual([]);
  });

  it('no component calls router.refresh directly outside the recorded exemptions', () => {
    const bad = violations().filter((h) => h.call === 'router.refresh');
    expect(
      bad.map((h) => `${h.file} → ${h.call}`),
      'use `useResilientRefresh(settled)` from `@/shared/navigation/resilient-router`, ' +
        'or add the file to BARE_REFRESH_ALLOWED with a reason',
    ).toEqual([]);
  });

  it('every recorded exemption still exists and still calls router.refresh', () => {
    for (const [rel, reason] of Object.entries(BARE_REFRESH_ALLOWED)) {
      const body = code(readFileSync(join(SRC, rel), 'utf8'));
      expect(body, `${rel} no longer calls router.refresh — drop the exemption`).toMatch(
        /\brouter\.refresh\s*\(/,
      );
      expect(reason.length, `${rel} needs a reason`).toBeGreaterThan(20);
    }
  });

  it('the guard exists and both hooks are exported', () => {
    const guard = readFileSync(join(SRC, GUARD), 'utf8');
    expect(guard).toMatch(/export function useResilientRouter\(/);
    expect(guard).toMatch(/export function useResilientRefresh\(/);
    // A deadline of zero would make every navigation a document load; a very long
    // one would make the guard decorative.
    const nav = /NAVIGATION_DEADLINE_MS = ([\d_]+)/.exec(guard);
    const ref = /REFRESH_DEADLINE_MS = ([\d_]+)/.exec(guard);
    expect(nav, 'the navigation deadline must be a literal so it can be reviewed').not.toBeNull();
    expect(ref).not.toBeNull();
    expect(Number(nav![1]!.replace(/_/g, ''))).toBeGreaterThanOrEqual(1_000);
    expect(Number(nav![1]!.replace(/_/g, ''))).toBeLessThanOrEqual(10_000);
    expect(Number(ref![1]!.replace(/_/g, ''))).toBeGreaterThanOrEqual(2_000);
    expect(Number(ref![1]!.replace(/_/g, ''))).toBeLessThanOrEqual(15_000);

    // The grace a refresh gets once its payload has arrived (ADR-005, second
    // amendment). Measured commits land 1–2 ms after the payload; below ~200 ms a
    // slow phone rendering a large page would reload for nothing, and at or above
    // the backstop the grace would never be what decides.
    const grace = /COMMIT_GRACE_MS = ([\d_]+)/.exec(guard);
    expect(grace, 'the commit grace must be a literal so it can be reviewed').not.toBeNull();
    const graceMs = Number(grace![1]!.replace(/_/g, ''));
    expect(graceMs).toBeGreaterThanOrEqual(200);
    expect(graceMs).toBeLessThan(Number(ref![1]!.replace(/_/g, '')));
    // …and it is armed from the payload's arrival, not from the click: the
    // resource-timing observer is what makes a short grace safe on a slow link.
    expect(guard).toMatch(/new PerformanceObserver\(/);
    expect(guard).toMatch(/searchParams\.has\('_rsc'\)/);
  });

  it('the scanner detects a reintroduced bare call (self-test)', () => {
    const sample = `
      'use client';
      import { useRouter } from 'next/navigation';
      export function X() {
        const router = useRouter();
        return <button onClick={() => router.push('/somewhere')} />;
      }
    `;
    const body = code(sample);
    expect(/\buseRouter\s*\(/.test(body)).toBe(true);
    expect(/\brouter\.push\s*\(/.test(body)).toBe(true);

    // …and that prose about it is not a violation.
    const prose = `
      // router.push is not used here — see the guard.
      /* router.refresh() would be wrong too. */
      export const NOTE = 1;
    `;
    expect(/\brouter\.push\s*\(/.test(code(prose))).toBe(false);
  });
});
