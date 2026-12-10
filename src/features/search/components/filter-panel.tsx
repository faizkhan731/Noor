import { ChevronDown } from 'lucide-react';

import { SCHOLAR_TITLES, TIMES_OF_DAY } from '@/config/site';
import { cn } from '@/lib/utils/cn';
import { Button } from '@/shared/ui/button';
import { Select } from '@/shared/ui/field';
import type { Catalogue } from '../queries';
import { BUDGET_OPTIONS, budgetValue, KEYS, type SearchFilters } from '../search-params';
import { AutoSubmit } from './auto-submit';

const EXPERIENCE_OPTIONS = [
  { value: '', label: 'Any experience' },
  { value: '1', label: '1+ years' },
  { value: '3', label: '3+ years' },
  { value: '5', label: '5+ years' },
  { value: '10', label: '10+ years' },
  { value: '15', label: '15+ years' },
];

const RATING_OPTIONS = [
  { value: '', label: 'Any rating' },
  { value: '4', label: '4★ and above' },
  { value: '4.5', label: '4.5★ and above' },
];

const MADHHAB_OPTIONS = [
  { value: '', label: 'Any' },
  { value: 'hanafi', label: 'Hanafi' },
  { value: 'shafii', label: 'Shafi‘i' },
  { value: 'maliki', label: 'Maliki' },
  { value: 'hanbali', label: 'Hanbali' },
  { value: 'jafari', label: 'Ja‘fari' },
];

/**
 * One collapsible facet. Native <details>, so it opens and closes before
 * hydration and with no client code; the chevron is the only motion, and it is
 * braked under reduced motion.
 *
 * `count` is the number of options ticked inside — shown on the summary so a
 * collapsed group still says it is doing something. Without it, a filter hidden
 * in a closed "Language" group is the usual answer to "why are there only two
 * results?".
 */
function Group({
  title,
  children,
  open,
  count = 0,
}: {
  title: string;
  children: React.ReactNode;
  open?: boolean;
  count?: number;
}) {
  return (
    <details
      open={open ?? count > 0}
      className="group/g border-b border-border py-1.5 last:border-b-0"
    >
      <summary
        className={cn(
          'flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-md',
          'text-base font-semibold text-heading [&::-webkit-details-marker]:hidden',
        )}
      >
        <span className="flex items-center gap-2">
          {title}
          {count > 0 && (
            <span
              data-tabular
              className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[0.6875rem] font-semibold text-primary-foreground"
            >
              {count}
              <span className="sr-only"> selected</span>
            </span>
          )}
        </span>
        <ChevronDown
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open/g:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <div className="mt-1 mb-2 flex flex-col gap-0.5">{children}</div>
    </details>
  );
}

/**
 * The row. The real <input> stays in the document, visible and hit-testable —
 * only its native paint is replaced (`appearance-none`) — so keyboard, screen
 * readers, `.check()` in the e2e suite and the no-JS GET form all see a plain
 * checkbox. The tick is a sibling SVG revealed by `peer-checked`, which keeps
 * it a pure-CSS state with no client code.
 */
const ROW =
  'group/row flex min-h-12 cursor-pointer items-start gap-3 rounded-lg px-2 py-2.5 text-base transition-colors hover:bg-surface-sunken -mx-2';

const BOX =
  'peer size-full cursor-pointer appearance-none border border-input-border bg-surface shadow-xs ' +
  'transition-[background-color,border-color,border-width] duration-150 motion-reduce:transition-none ' +
  'group-hover/row:border-primary/60 checked:border-primary ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]';

function CheckRow({
  name,
  value,
  label,
  checked,
  hint,
}: {
  name: string;
  value: string;
  label: string;
  checked: boolean;
  hint?: string;
}) {
  return (
    <label className={ROW}>
      <span className="relative mt-px grid size-5 shrink-0 place-items-center">
        <input
          type="checkbox"
          name={name}
          value={value}
          defaultChecked={checked}
          className={cn(BOX, 'rounded-[0.3125rem] checked:bg-primary')}
        />
        <svg
          viewBox="0 0 16 16"
          aria-hidden="true"
          className="pointer-events-none absolute hidden size-3 text-primary-foreground peer-checked:block"
          fill="none"
          stroke="currentColor"
        >
          <path
            d="M3 8.5 6.5 12 13 4.5"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="leading-snug text-subtle-foreground transition-colors group-hover/row:text-foreground group-has-[:checked]/row:font-medium group-has-[:checked]/row:text-foreground">
          {label}
        </span>
        {hint && <span className="text-xs leading-snug text-muted-foreground">{hint}</span>}
      </span>
    </label>
  );
}

function RadioRow({
  name,
  value,
  label,
  checked,
}: {
  name: string;
  value: string;
  label: string;
  checked: boolean;
}) {
  return (
    <label className={cn(ROW, 'items-center')}>
      <span className="grid size-5 shrink-0 place-items-center">
        {/* The dot is the surface showing through a thick primary border — one
            element, no overlay, and it reads as a filled ring on the ivory ground. */}
        <input
          type="radio"
          name={name}
          value={value}
          defaultChecked={checked}
          className={cn(BOX, 'rounded-full checked:border-[5px]')}
        />
      </span>
      <span className="leading-snug text-subtle-foreground transition-colors group-hover/row:text-foreground group-has-[:checked]/row:font-medium group-has-[:checked]/row:text-foreground">
        {label}
      </span>
    </label>
  );
}

/**
 * The filter panel is a plain GET form.
 *
 * Once hydrated it applies on change via <AutoSubmit>. Before hydration — or if
 * the JS bundle never arrives — the Apply button submits and the browser builds
 * the same URL, which the server parses (`budget` included). The filters are a
 * server feature that happens to have an enhancement.
 *
 * What this does **not** cover is a browser with JavaScript switched off
 * entirely. This panel renders inside the `/scholars` Suspense boundary, and
 * under Cache Components (ADR-001) that boundary always streams after the
 * prerendered shell: React sends the content into a hidden container and reveals
 * it with a small *inline* script. Inline scripts run whether or not the bundle
 * loads, which is why the unhydrated case works; with JavaScript disabled they
 * do not run at all, and the visitor sees the skeleton. Making the results
 * render without any script would mean awaiting `searchParams` outside Suspense,
 * which Cache Components rejects at build time — i.e. giving up the static
 * shell on this route. That trade has not been made.
 *
 * Collapsible groups use native <details>, so the panel is fully operable
 * before hydration.
 */
export function FilterPanel({
  filters,
  catalogue,
  className,
  idPrefix = 'f',
}: {
  filters: SearchFilters;
  catalogue: Catalogue;
  className?: string;
  idPrefix?: string;
}) {
  return (
    <form
      action="/scholars"
      method="get"
      className={cn('flex flex-col', className)}
      aria-label="Filter scholars"
    >
      <AutoSubmit />

      {/* Preserve state owned by other controls. Without these, applying a
          filter would silently discard the user's search text and sort order. */}
      {filters.q && <input type="hidden" name={KEYS.q} value={filters.q} />}
      {filters.city && <input type="hidden" name={KEYS.city} value={filters.city} />}
      {filters.state && <input type="hidden" name={KEYS.state} value={filters.state} />}
      {filters.country && <input type="hidden" name={KEYS.country} value={filters.country} />}
      {/* No panel control for maslak (see the madhhab group below), so it is
          carried like the other externally-set keys rather than dropped by the
          next filter change. */}
      {filters.maslak && <input type="hidden" name={KEYS.maslak} value={filters.maslak} />}
      {filters.sort !== 'relevance' && (
        <input type="hidden" name={KEYS.sort} value={filters.sort} />
      )}

      <Group
        title="Show only"
        open
        count={Number(filters.verified) + Number(filters.imamat)}
      >
        <CheckRow
          name={KEYS.verified}
          value="1"
          label="Sanad Verified only"
          checked={filters.verified}
          hint="Certificates checked by a person at Noor"
        />
        {/* Distinct from the `imam` title below, deliberately. The title is a
            credential; this is an offer, and a Hafiz with no imam title may well
            lead Tarawih. A masjid committee is searching for the offer. */}
        <CheckRow
          name={KEYS.imamat}
          value="1"
          label="Available for Imamat"
          checked={filters.imamat}
          hint="Daily prayers, Jumu‘ah or Tarawih"
        />
      </Group>

      <Group title="Available" count={filters.times.length}>
        {TIMES_OF_DAY.map((t) => (
          <CheckRow
            key={t.value}
            name={KEYS.time}
            value={t.value}
            label={t.label}
            checked={filters.times.includes(t.value)}
            hint={t.hint}
          />
        ))}
      </Group>

      <Group title="Title" count={filters.titles.length}>
        {SCHOLAR_TITLES.map((t) => (
          <CheckRow
            key={t.value}
            name={KEYS.title}
            value={t.value}
            label={t.label}
            checked={filters.titles.includes(t.value)}
            hint={t.description}
          />
        ))}
      </Group>

      <Group title="Service" count={filters.services.length}>
        {catalogue.services.map((s) => (
          <CheckRow
            key={s.slug}
            name={KEYS.service}
            value={s.slug}
            label={s.name}
            checked={filters.services.includes(s.slug)}
          />
        ))}
      </Group>

      <Group title="Teaches">
        <RadioRow name={KEYS.teaches} value="" label="Anyone" checked={!filters.teaches} />
        <RadioRow
          name={KEYS.teaches}
          value="female"
          label="Girls and women"
          checked={filters.teaches === 'female'}
        />
        <RadioRow
          name={KEYS.teaches}
          value="male"
          label="Boys and men"
          checked={filters.teaches === 'male'}
        />
      </Group>

      <Group title="Format" open count={filters.mode ? 1 : 0}>
        <RadioRow name={KEYS.mode} value="" label="Any" checked={!filters.mode} />
        <RadioRow
          name={KEYS.mode}
          value="online"
          label="Teaches online"
          checked={filters.mode === 'online'}
        />
        <RadioRow
          name={KEYS.mode}
          value="offline"
          label="Teaches in person"
          checked={filters.mode === 'offline'}
        />
      </Group>

      <Group title="Language" open={filters.languages.length > 0} count={filters.languages.length}>
        {catalogue.languages.map((l) => (
          <CheckRow
            key={l.code}
            name={KEYS.lang}
            value={l.code}
            label={l.name}
            checked={filters.languages.includes(l.code)}
          />
        ))}
      </Group>

      <Group
        title="Experience"
        open={Boolean(filters.experience)}
        count={filters.experience ? 1 : 0}
      >
        <label htmlFor={`${idPrefix}-exp`} className="sr-only">
          Minimum experience
        </label>
        <Select
          id={`${idPrefix}-exp`}
          name={KEYS.experience}
          defaultValue={filters.experience ? String(filters.experience) : ''}
          className="h-12 bg-surface text-base"
        >
          {EXPERIENCE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      </Group>

      <Group title="Budget" open={Boolean(filters.maxRate)} count={filters.maxRate ? 1 : 0}>
        <label htmlFor={`${idPrefix}-budget`} className="sr-only">
          Maximum budget
        </label>
        {/* One control, because an amount without a period is not a budget. */}
        <Select
          id={`${idPrefix}-budget`}
          name={KEYS.budget}
          defaultValue={budgetValue(filters)}
          className="h-12 bg-surface text-base"
        >
          <option value="">Any budget</option>
          {BUDGET_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      </Group>

      <Group title="Rating" open={Boolean(filters.minRating)} count={filters.minRating ? 1 : 0}>
        <label htmlFor={`${idPrefix}-rating`} className="sr-only">
          Minimum rating
        </label>
        <Select
          id={`${idPrefix}-rating`}
          name={KEYS.minRating}
          defaultValue={filters.minRating ? String(filters.minRating) : ''}
          className="h-12 bg-surface text-base"
        >
          {RATING_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      </Group>

      {/* Offered so a community can find scholars who follow what they follow.
          Never used to rank (PRD TS-4). */}
      <Group
        title="School of thought"
        open={Boolean(filters.madhhab)}
        count={filters.madhhab ? 1 : 0}
      >
        <p className="mb-2 text-xs leading-relaxed text-muted-foreground">
          Optional, and self-declared. Noor takes no position — this only filters, it never affects
          the order of results.
        </p>
        <label htmlFor={`${idPrefix}-madhhab`} className="sr-only">
          Fiqh madhhab
        </label>
        <Select
          id={`${idPrefix}-madhhab`}
          name={KEYS.madhhab}
          defaultValue={filters.madhhab ?? ''}
          className="h-12 bg-surface text-base"
        >
          {MADHHAB_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      </Group>

      {/* Hidden once AutoSubmit marks the form enhanced; essential without JS. */}
      <div className="mt-4 flex flex-col gap-2 [form[data-enhanced]_&]:hidden">
        <Button type="submit" size="md">
          Apply filters
        </Button>
      </div>
    </form>
  );
}
