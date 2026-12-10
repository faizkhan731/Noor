'use client';

import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Search, X } from 'lucide-react';

import { NEED_TYPES, REQUEST_AUDIENCES, TIMES_OF_DAY } from '@/config/site';
import { useResilientRouter } from '@/shared/navigation/resilient-router';
import { Button } from '@/shared/ui/button';
import { ChipToggle } from '@/shared/ui/choice-group';
import { Input, Label, Select } from '@/shared/ui/field';

import {
  boardUrl,
  countBoardFilters,
  parseBoardParams,
  withBoardFilter,
  type BoardParams,
} from '../board-params';

/**
 * Board filters.
 *
 * The URL is the state, so this component holds none: it reads the current
 * params, and every control writes a new URL. That means the back button works,
 * a filtered board is shareable, and the server re-renders from the params
 * rather than from anything this component remembers.
 *
 * `router.replace`, not `push`, for facet toggles — otherwise ticking four boxes
 * puts four entries in the history and "back" walks the user through their own
 * clicks instead of leaving the board.
 */
export function BoardFilters() {
  const router = useResilientRouter();
  const searchParams = useSearchParams();

  const query = searchParams.toString();
  const params = parseBoardParams(Object.fromEntries(searchParams.entries()));
  const active = countBoardFilters(params);

  /*
    Busy is derived from the URL actually changing, not from a React transition.
    `useTransition`'s flag tracks the router, and a programmatic navigation on
    Next 16.2.12 sometimes never commits (`shared/navigation/resilient-router.ts`),
    which left this panel announcing `aria-busy` for ever. Holding the query
    string we navigated *away* from means the flag is true exactly while the URL
    has not moved, with no effect to keep in sync.
  */
  const [from, setFrom] = useState<string | null>(null);
  const pending = from !== null && from === query;

  const go = (patch: Partial<BoardParams>) => {
    setFrom(query);
    router.replace(boardUrl('/dashboard/opportunities', withBoardFilter(params, patch)), {
      scroll: false,
    });
  };

  const toggle = <T extends string>(list: T[], value: T): T[] =>
    list.includes(value) ? list.filter((x) => x !== value) : [...list, value];

  return (
    <div
      className="flex flex-col gap-5 rounded-xl border border-border bg-surface p-5 shadow-xs lg:sticky lg:top-24 lg:self-start"
      // Announced when results change underneath, so a screen-reader user is not
      // left guessing whether a tick did anything.
      aria-busy={pending}
    >
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const value = new FormData(e.currentTarget).get('q');
          go({ q: typeof value === 'string' && value.trim() ? value.trim() : undefined });
        }}
      >
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute start-3.5 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            name="q"
            defaultValue={params.q ?? ''}
            placeholder="Search requests"
            aria-label="Search requests"
            className="h-14 ps-11 text-base"
          />
        </div>
        <Button type="submit" variant="neutral" size="sm">
          Search
        </Button>
      </form>

      <fieldset className="flex flex-col gap-2.5">
        <legend className="mb-1 text-base font-semibold text-muted-foreground">
          What they need
        </legend>
        <div className="flex flex-wrap gap-2">
          {NEED_TYPES.map((n) => (
            <ChipToggle
              key={n.value}
              name="service"
              value={n.value}
              label={n.label}
              checked={params.services.includes(n.value)}
              onChange={() => go({ services: toggle(params.services, n.value) })}
            />
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2.5">
        <legend className="mb-1 text-base font-semibold text-muted-foreground">When</legend>
        <div className="flex flex-wrap gap-2">
          {TIMES_OF_DAY.map((t) => (
            <ChipToggle
              key={t.value}
              name="time"
              value={t.value}
              label={t.label}
              checked={params.times.includes(t.value)}
              onChange={() => go({ times: toggle(params.times, t.value) })}
            />
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
        <div className="flex flex-col gap-2">
          <Label className="text-lg" htmlFor="board-mode">
            How
          </Label>
          <Select
            id="board-mode"
            value={params.mode ?? ''}
            className="h-14 text-base"
            onChange={(e) => go({ mode: (e.target.value || undefined) as BoardParams['mode'] })}
          >
            <option value="">Online or in person</option>
            <option value="online">Online only</option>
            <option value="offline">In person only</option>
          </Select>
        </div>

        <div className="flex flex-col gap-2">
          <Label className="text-lg" htmlFor="board-audience">
            Who for
          </Label>
          <Select
            id="board-audience"
            value={params.audience ?? ''}
            className="h-14 text-base"
            onChange={(e) =>
              go({ audience: (e.target.value || undefined) as BoardParams['audience'] })
            }
          >
            <option value="">Anyone</option>
            {REQUEST_AUDIENCES.map((a) => (
              <option key={a.value} value={a.value}>
                {a.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {active > 0 && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="self-start"
          onClick={() => {
            setFrom(query);
            router.replace('/dashboard/opportunities', { scroll: false });
          }}
        >
          <X aria-hidden="true" />
          Clear {active} {active === 1 ? 'filter' : 'filters'}
        </Button>
      )}
    </div>
  );
}
