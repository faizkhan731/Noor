import { NotFoundState } from '@/shared/feedback/not-found-state';
import { SiteFooter } from '@/shared/layout/site-footer';
import { SiteHeader } from '@/shared/layout/site-header';

/**
 * The 404 for a URL that matches no route at all.
 *
 * Deliberately no `account` slot. `not-found.tsx` is part of every route's render
 * tree, so a session read here is a session read everywhere: adding one turned
 * `/login` and `/kitchen-sink` from `○ Static` into `◐ Partial Prerender` in the
 * build output. Auth buttons on a 404 are not worth making the whole site
 * dynamic — the header still links home, which is what someone who has hit a dead
 * end actually needs.
 *
 * The body is shared with the public routes that render a not-found state
 * *inline*, because `notFound()` answers 500 on those routes — see
 * `shared/feedback/not-found-state.tsx` for the measurement. This file supplies
 * the chrome those routes get from their own layout.
 */
export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="flex flex-1 flex-col">
        <NotFoundState />
      </main>
      <SiteFooter />
    </>
  );
}
