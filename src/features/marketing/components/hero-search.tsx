import { MapPin, Search } from 'lucide-react';

import { SCHOLAR_TITLES } from '@/config/site';
import { Button } from '@/shared/ui/button';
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
const FIELD =
  'h-10 border-transparent bg-transparent shadow-none hover:border-transparent sm:h-10 px-0';

/**
 * A plain GET form. No client component, no state, no JavaScript.
 *
 * This is the most important control on the site, so it must work on the
 * slowest device before hydration and on a flaky connection where the bundle
 * never arrives. Submitting produces `/scholars?category=…&city=…`, which makes the
 * URL the state from the very first interaction — shareable, crawlable, and
 * correct under the back button (docs/05 §1).
 *
 * It sits on the ivory hero: the panel is `--surface`, the edge is the gold hairline, and the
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
    <form
      action="/scholars"
      method="get"
      role="search"
      aria-label="Find a scholar"
      className="flex w-full max-w-2xl flex-col gap-1 rounded-[20px] border border-border bg-surface p-2 text-start shadow-[0_18px_40px_-26px_rgba(6,74,53,0.55)] sm:flex-row sm:items-stretch"
    >
      <div className="flex flex-1 flex-col justify-center gap-0.5 px-5 py-3">
        <label htmlFor="hero-title" className="text-[13px] font-semibold text-muted-foreground">
          What do you need?
        </label>
        <Select id="hero-title" name={CATEGORY_FIELD} defaultValue="" className={FIELD}>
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

      <div className="mx-5 h-px bg-border sm:mx-0 sm:my-2 sm:h-auto sm:w-px" aria-hidden="true" />

      <div className="flex flex-1 flex-col justify-center gap-0.5 px-5 py-3">
        <label htmlFor="hero-city" className="text-[13px] font-semibold text-muted-foreground">
          Where?
        </label>
        <div className="relative">
          <MapPin
            className="pointer-events-none absolute start-0 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            id="hero-city"
            name="city"
            type="search"
            list="hero-city-options"
            autoComplete="off"
            placeholder="City or state"
            className={`${FIELD} ps-6`}
          />
          <datalist id="hero-city-options">
            {places.map((place) => (
              <option key={place} value={place} />
            ))}
          </datalist>
        </div>
      </div>

      <Button type="submit" size="md" className="m-1 sm:shrink-0">
        <Search aria-hidden="true" />
        Search
      </Button>
    </form>
  );
}
