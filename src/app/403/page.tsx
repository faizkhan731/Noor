import type { Metadata } from 'next';
import { forbidden } from 'next/navigation';

export const metadata: Metadata = {
  title: 'Not permitted',
  robots: { index: false, follow: false },
};

/**
 * The proxy's rewrite target for a refused request (ADR-010).
 *
 * It renders nothing of its own: `forbidden()` hands rendering to
 * `app/forbidden.tsx`, and — the point of the exercise — does it **at prerender
 * time**, so the build stores this route as a 403. A rewrite to it then answers
 * 403 while the address bar keeps the URL the user tried.
 *
 * That is the whole reason this is a page that throws rather than a page that
 * renders the UI: a rewrite's own `status` is dropped by Next's router, and a
 * page has no other way to set one. Before ADR-010 this route rendered the 403
 * markup itself and every refusal answered 200.
 */
export default function ForbiddenRoute() {
  forbidden();
}
