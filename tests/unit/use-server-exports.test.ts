import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * A `'use server'` file may export **only async functions**.
 *
 * This is a Next.js rule, not a style preference, and breaking it is unusually
 * expensive to diagnose:
 *
 *   - `tsc`, `eslint` and `next build` are all **clean**. Nothing catches it.
 *   - It only detonates when the module is pulled into a client reference graph.
 *     Two schemas sat in `features/moderation/actions.ts` and
 *     `features/reviews/actions.ts` for two milestones doing no harm, because
 *     nothing had yet imported them from a client component.
 *   - When it does fire, the error is
 *     `A "use server" file can only export async functions, found object`, thrown
 *     at *module evaluation of an SSR chunk*. The stack names a Turbopack chunk
 *     rather than the offending export.
 *   - The response is a bare 500 on the action POST, and the **visible** symptom is
 *     that some unrelated form on the same page silently stops working. Adding the
 *     TS-5 report control to `/scholars/[slug]` is what killed the *enquiry*
 *     composer on that page. Only two E2E specs noticed.
 *
 * So this reads the real source tree — the same stance as the contrast gate, which
 * reads the real token file — and fails in milliseconds instead.
 *
 * Schemas and constants belong in `features/<slice>/schemas.ts`, which is already
 * the convention in `auth`, `booking`, `onboarding`, `requests`, `account`,
 * `marketing`, `moderation` and `reviews`.
 */

const SRC = join(process.cwd(), 'src');

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (path.endsWith('.ts') || path.endsWith('.tsx')) out.push(path);
  }
  return out;
}

/** Only the directive on the first non-empty line makes a whole file a server module. */
function isUseServerModule(source: string): boolean {
  const firstCode = source
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l.length > 0 && !l.startsWith('//') && !l.startsWith('/*') && !l.startsWith('*'));
  return firstCode === `'use server';` || firstCode === `"use server";`;
}

/**
 * Every exported binding that is not an async function or a type.
 *
 * `export const x = createAction(...)` is allowed: `createAction` returns an async
 * function, which is the whole point of the wrapper. Everything else — an object, an
 * array, a string, a `z.object(...)` — is a violation.
 */
function offendingExports(source: string): string[] {
  const bad: string[] = [];

  for (const line of source.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('export ')) continue;

    // Types and interfaces are erased before the module ever reaches the runtime.
    if (/^export\s+(type|interface)\b/.test(trimmed)) continue;
    // `export { x } from './y'` re-exports whatever that module exports; the rule
    // applies there too, and a re-export in an action file is worth flagging.
    if (/^export\s+async\s+function\b/.test(trimmed)) continue;
    if (/^export\s+const\s+[A-Za-z0-9_$]+\s*=\s*createAction\b/.test(trimmed)) continue;
    if (/^export\s+const\s+[A-Za-z0-9_$]+\s*=\s*async\b/.test(trimmed)) continue;
    if (trimmed === 'export {};') continue;

    bad.push(trimmed.replace(/\s*[={].*$/, ''));
  }

  return bad;
}

const serverModules = walk(SRC)
  .map((path) => ({ path, source: readFileSync(path, 'utf8') }))
  .filter(({ source }) => isUseServerModule(source));

describe(`'use server' modules export only async functions`, () => {
  it('finds the action modules, so an empty pass is impossible', () => {
    // If a refactor moves every action somewhere this walk does not reach, the
    // suite must fail rather than vacuously pass.
    expect(serverModules.length).toBeGreaterThanOrEqual(10);
  });

  it.each(serverModules.map((m) => [m.path.slice(SRC.length + 1), m.source] as const))(
    '%s',
    (_name, source) => {
      expect(offendingExports(source)).toEqual([]);
    },
  );
});
