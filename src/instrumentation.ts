import { checkServerEnv, formatProblems } from '@/config/env';

/**
 * Runs once when the server starts, before it serves anything.
 *
 * The point is *when*: a configuration mistake found here costs a failed deploy,
 * and the same mistake found at the point of use costs whatever a user was
 * trying to do. Vercel keeps the previous deployment serving when a new one
 * fails to boot, so throwing here is the safe direction.
 *
 * Errors throw in production only. In development a missing Turnstile key or
 * site URL is normal and expected, and refusing to start would make the project
 * hostile to clone and run.
 */
export function register() {
  // The edge runtime has no process.env in the same shape and does not need this
  // check — the Node server is where the privileged clients live.
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;

  // `pnpm start` on a laptop is also NODE_ENV=production, and a developer
  // smoke-testing a production build against the local Supabase stack should not
  // be blocked by rules about https and public URLs. The default is still strict
  // — a real deployment sets nothing and gets the full check — but the escape
  // hatch is explicit, so opting out is a visible act rather than a habit.
  const isProduction =
    process.env.NODE_ENV === 'production' && process.env.NOOR_ALLOW_INSECURE_ENV !== '1';

  const problems = checkServerEnv(process.env, { isProduction });

  if (problems.length === 0) return;

  const errors = problems.filter((p) => p.severity === 'error');
  const warnings = problems.filter((p) => p.severity === 'warning');

  if (warnings.length > 0) {
    console.warn(`[env] Running with degraded features:\n${formatProblems(warnings)}`);
  }

  if (errors.length === 0) return;

  const report = `[env] Environment is not fit to serve:\n${formatProblems(errors)}`;

  if (!isProduction) {
    console.warn(`${report}\n[env] Continuing anyway because this is not a production build.`);
    return;
  }

  throw new Error(report);
}
