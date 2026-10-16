export type NavItem = { label: string; href: string; description?: string };

/**
 * In-page destinations (`/#…`) are rendered as plain `<a>`, not `<Link>`, by the
 * header and footer — see `isHashHref`. `#services` is the home page's
 * browse-by-service section (`ServicesDirectory`); it pointed at nothing until
 * that section existed.
 */
export const primaryNav: NavItem[] = [
  { label: 'Find scholars', href: '/scholars' },
  { label: 'Services', href: '/#services' },
  { label: 'How it works', href: '/#how-it-works' },
  { label: 'About', href: '/about' },
];

export const footerNav: { title: string; items: NavItem[] }[] = [
  {
    title: 'Find',
    items: [
      { label: 'Browse all scholars', href: '/scholars' },
      { label: 'Hafiz', href: '/scholars?title=hafiz' },
      { label: 'Qari', href: '/scholars?title=qari' },
      { label: 'Imam for Tarawih', href: '/scholars?service=tarawih' },
      // `mode=online`, the key the parser reads — `online=1` was dropped, as it
      // was on the matching popular-search chip below. Every href in this file
      // is parsed in `tests/unit/nav-links.test.ts`, so a dead key now fails.
      { label: 'Qur’an teachers (online)', href: '/scholars?service=quran-teaching&mode=online' },
    ],
  },
  {
    title: 'For scholars',
    items: [
      { label: 'Create an account', href: '/join' },
      { label: 'Create your profile', href: '/become-a-scholar' },
      { label: 'How Sanad verification works', href: '/about#sanad' },
      { label: 'Pricing', href: '/pricing' },
      { label: 'Sign in', href: '/login' },
    ],
  },
  {
    title: 'Company',
    items: [
      { label: 'About Noor', href: '/about' },
      { label: 'Contact', href: '/contact' },
      { label: 'FAQ', href: '/faq' },
    ],
  },
  {
    title: 'Legal',
    items: [
      { label: 'Privacy policy', href: '/privacy' },
      { label: 'Terms of use', href: '/terms' },
      { label: 'Safeguarding', href: '/safeguarding' },
    ],
  },
];

/** Chips under the hero search — the searches we expect to matter most. */
export const popularSearches: NavItem[] = [
  { label: 'Hafiz', href: '/scholars?title=hafiz' },
  { label: 'Tarawih Imam', href: '/scholars?service=tarawih' },
  /* `mode=online`, not `online=1`. The key the parser reads is `mode`
     (`features/search/search-params.ts` KEYS), so `online=1` was silently dropped
     and this chip promised an online filter it did not apply — the label lied
     about the result set for as long as it has existed. */
  { label: 'Qur’an teacher (online)', href: '/scholars?service=quran-teaching&mode=online' },
  { label: 'Female teacher', href: '/scholars?teaches=female' },
  { label: 'Qari', href: '/scholars?title=qari' },
];

/**
 * Whether a nav href carries a fragment.
 *
 * Such links must be plain `<a>` elements, not `next/link`. On Next 16.2.12 an
 * unprefetched client navigation to `/#how-it-works` stores the *hash* in the
 * router's cached canonical URL for `/` (`createHrefFromUrl` in
 * `segment-cache/cache.js` includes it), and every later navigation to that
 * route appends its own hash to the cached one: `/#how-it-works#services`. The
 * same router also swallows a click on the hash you are already at, so
 * "How it works" did nothing the second time. A native fragment link has neither
 * problem — same-document jumps are the browser's, and a cross-page one is a
 * document load of a static page.
 */
export function isHashHref(href: string): boolean {
  return href.includes('#');
}
