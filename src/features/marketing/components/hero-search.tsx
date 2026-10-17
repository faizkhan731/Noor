import Link from 'next/link';
import { MapPin, Search, Sparkles } from 'lucide-react';

import { popularSearches } from '@/config/nav';
import { SCHOLAR_TITLES } from '@/config/site';
import { Button } from '@/shared/ui/button';
import { Chip } from '@/shared/ui/badge';
import { Input, Select } from '@/shared/ui/field';
import { HERO_SERVICE_OPTIONS } from '../hero-options';
import { getPlaceSuggestions } from '../queries';

/**
 * The select's field name. Titles and services share one slug namespace
 * (`features/search/categories.ts`, asserted disjoint in
 * `supabase/tests/taxonomy.test.sql`), so one key carries either, and the search
 * folds it into `title=` / `service=` before rendering. One `<select>` cannot
 * submit under two different names, and this form must work without JavaScript.
 *
 * It used to submit services as `title=service:<slug>`, which the parser
 * dropped: every "By service" option returned every scholar.
 */
const CATEGORY_FIELD = 'category';

/** The two fields share one look: no box of their own, the panel is the box. */
const FIELD = 'h-12 border-transparent bg-transparent shadow-none hover:border-transparent sm:h-12';

/**
 * A plain GET form. No client component, no state, no JavaScript.
 *
 * This is the most important control on the site, so it must work on the
 * slowest device before hydration and on a flaky connection where the bundle
 * never arrives. Submitting produces `/scholars?category=…&city=…`, which makes the
 * URL the state from the very first interaction — shareable, crawlable, and
 * correct under the back button (docs/05 §1).
 *
 * It sits on the hero's ink surface, so every token here is the remapped one:
 * the panel is `--surface` (ink-raised), the edge is the gold hairline, and the
 * labels are real, visible text rather than `sr-only` — a field you can read the
 * name of before you type is the luxury here, not the blur.
 *
 * The place field suggests every active city and state through a native
 * `<datalist>`, which also needs no JavaScript. It used to rely on the browser's
 * `address-level2` autofill, which only ever offered what that browser had typed
 * before — never the places Noor actually lists.
 */
export async function HeroSearch() {
  const places = await getPlaceSuggestions();

  return (
    <div className="flex w-full max-w-3xl flex-col items-center gap-5">
      <form
        action="/scholars"
        method="get"
        role="search"
        aria-label="Find a scholar"
        className="relative flex w-full flex-col gap-1 rounded-2xl border edge-gold bg-surface/85 p-2 text-start shadow-2xl backdrop-blur-xl sm:flex-row sm:items-stretch sm:rounded-full sm:p-2 sm:ps-4"
      >
        <div className="flex flex-1 flex-col justify-center px-3 pt-2 sm:px-2 sm:pt-1.5">
          <label
            htmlFor="hero-title"
            className="ps-1 text-[0.6875rem] font-semibold tracking-[0.12em] text-accent-text uppercase"
          >
            Looking for
          </label>
          <Select
            id="hero-title"
            name={CATEGORY_FIELD}
            defaultValue=""
            className={`${FIELD} -mt-1 ps-1`}
          >
            <option value="">Any scholar or service</option>
            <optgroup label="By title">
              {SCHOLAR_TITLES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="By service">
              {HERO_SERVICE_OPTIONS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </optgroup>
          </Select>
        </div>

        <div className="mx-4 h-px bg-border sm:mx-0 sm:my-3 sm:h-auto sm:w-px" aria-hidden="true" />

        <div className="flex flex-1 flex-col justify-center px-3 pt-2 sm:px-4 sm:pt-1.5">
          <label
            htmlFor="hero-city"
            className="ps-1 text-[0.6875rem] font-semibold tracking-[0.12em] text-accent-text uppercase"
          >
            City or state
          </label>
          <div className="relative -mt-1">
            <MapPin
              className="pointer-events-none absolute start-1 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="hero-city"
              name="city"
              type="search"
              list="hero-city-options"
              autoComplete="off"
              placeholder="Hyderabad, Lucknow…"
              className={`${FIELD} ps-7`}
            />
            <datalist id="hero-city-options">
              {places.map((place) => (
                <option key={place} value={place} />
              ))}
            </datalist>
          </div>
        </div>

        <Button type="submit" size="xl" shape="pill" className="mt-2 sm:mt-0 sm:self-center">
          <Search aria-hidden="true" />
          Find scholars
        </Button>
      </form>

      <div className="flex flex-wrap items-center justify-center gap-2">
        <span className="me-1 flex items-center gap-1.5 text-sm text-muted-foreground">
          <Sparkles className="size-3.5 text-accent-text" aria-hidden="true" />
          Popular
        </span>
        {popularSearches.map((item) => (
          <Chip key={item.href} asChild variant="quiet" size="sm">
            <Link
              href={item.href}
              /* Five alternative result sets, speculatively rendered on every home
                 and browse page view, for a shortcut most visitors scroll past.
                 See `shared/layout/nav-prefetch.ts`. */
              prefetch={false}
            >
              {item.label}
            </Link>
          </Chip>
        ))}
      </div>
    </div>
  );
}
