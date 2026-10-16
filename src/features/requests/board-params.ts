import { z } from 'zod';

import { NEED_TYPES, REQUEST_AUDIENCES, TIMES_OF_DAY } from '@/config/site';

/**
 * The board's URL contract.
 *
 * Same shape and same reasoning as `features/search/search-params.ts`: the URL
 * is the state, so a filtered board is shareable and correct under the back
 * button, and the page ships no client-side data-fetching library.
 *
 * Deliberately total — an unknown or hand-edited value is dropped, never
 * rejected. The worst outcome for a bad filter is that it is ignored.
 */
export const BOARD_KEYS = {
  q: 'q',
  city: 'city',
  state: 'state',
  service: 'service',
  mode: 'mode',
  time: 'time',
  audience: 'for',
  page: 'page',
} as const;

const NEED_VALUES = NEED_TYPES.map((n) => n.value) as string[];
const TIME_VALUES = TIMES_OF_DAY.map((t) => t.value) as string[];
const AUDIENCE_VALUES = REQUEST_AUDIENCES.map((a) => a.value) as string[];

const schema = z.object({
  q: z.string().trim().min(1).max(120).optional().catch(undefined),
  city: z.string().trim().max(120).optional().catch(undefined),
  state: z.string().trim().max(120).optional().catch(undefined),
  services: z.array(z.string().max(60)).max(12).catch([]),
  mode: z.enum(['online', 'offline', 'both']).optional().catch(undefined),
  times: z
    .array(z.enum(['morning', 'afternoon', 'evening', 'night']))
    .max(4)
    .catch([]),
  audience: z
    .enum(['myself', 'children', 'family', 'institute', 'masjid'])
    .optional()
    .catch(undefined),
  page: z.coerce.number().int().min(1).max(500).catch(1),
});

export type BoardParams = z.infer<typeof schema>;
export type RawParams = Record<string, string | string[] | undefined>;

/** `?service=hifz&service=tajweed` and `?service=hifz,tajweed` mean the same. */
function toList(value: string | string[] | undefined): string[] {
  if (value === undefined) return [];
  const raw = Array.isArray(value) ? value : [value];
  return [
    ...new Set(
      raw
        .flatMap((v) => v.split(','))
        .map((v) => v.trim())
        .filter(Boolean),
    ),
  ];
}

function first(value: string | string[] | undefined): string | undefined {
  const v = Array.isArray(value) ? value[0] : value;
  return v?.trim() || undefined;
}

export function parseBoardParams(params: RawParams): BoardParams {
  return schema.parse({
    q: first(params[BOARD_KEYS.q]),
    city: first(params[BOARD_KEYS.city]),
    state: first(params[BOARD_KEYS.state]),
    services: toList(params[BOARD_KEYS.service]).filter((s) => NEED_VALUES.includes(s)),
    mode: first(params[BOARD_KEYS.mode]),
    times: toList(params[BOARD_KEYS.time]).filter((t) => TIME_VALUES.includes(t)),
    audience: AUDIENCE_VALUES.includes(first(params[BOARD_KEYS.audience]) ?? '')
      ? first(params[BOARD_KEYS.audience])
      : undefined,
    page: first(params[BOARD_KEYS.page]),
  });
}

/** Defaults are omitted, so an unfiltered board's canonical URL is bare. */
export function boardQueryString(p: Partial<BoardParams>): string {
  const sp = new URLSearchParams();
  if (p.q) sp.set(BOARD_KEYS.q, p.q);
  if (p.city) sp.set(BOARD_KEYS.city, p.city);
  if (p.state) sp.set(BOARD_KEYS.state, p.state);
  for (const s of p.services ?? []) sp.append(BOARD_KEYS.service, s);
  if (p.mode) sp.set(BOARD_KEYS.mode, p.mode);
  for (const t of p.times ?? []) sp.append(BOARD_KEYS.time, t);
  if (p.audience) sp.set(BOARD_KEYS.audience, p.audience);
  if (p.page && p.page > 1) sp.set(BOARD_KEYS.page, String(p.page));
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

export function boardUrl(pathname: string, p: Partial<BoardParams>): string {
  return `${pathname}${boardQueryString(p)}`;
}

/** A filter change resets pagination — landing on page 7 of a two-page result
 *  set is the classic faceted-search bug. */
export function withBoardFilter(p: BoardParams, patch: Partial<BoardParams>): BoardParams {
  return { ...p, ...patch, page: 1 };
}

export function countBoardFilters(p: BoardParams): number {
  return (
    (p.q ? 1 : 0) +
    (p.city ? 1 : 0) +
    (p.state ? 1 : 0) +
    p.services.length +
    (p.mode ? 1 : 0) +
    p.times.length +
    (p.audience ? 1 : 0)
  );
}
