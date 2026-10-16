-- ═════════════════════════════════════════════════════════════════════════════
-- 0023 · Recurring engagements
--
-- Most of what this marketplace actually arranges repeats. A hifz class is
-- Tuesday and Thursday evenings for a year. Tarawih is every night of Ramadan.
-- Until now a booking could only say "starting around the 3rd", which turned a
-- standing weekly commitment into a single ambiguous date and left the real
-- schedule to be agreed in chat, where nothing can be exported or held to.
--
-- **A weekly pattern on the booking, not a series of rows.** Two columns, no
-- new table, no generated occurrences:
--
--     recurs_weekly_on  smallint[]   -- 0 = Sunday … 6 = Saturday
--     recurs_until      date
--
-- Materialising occurrences would mean a row per session — thousands per year
-- per engagement — plus an exception model for the evening someone cancels, plus
-- a job to extend the horizon. None of that is needed to answer the questions
-- this product asks of a booking ("what did we agree", "put it in my calendar"),
-- and the same reasoning already governs `availability_rules`: rules, not slots.
--
-- The pattern maps directly onto an iCalendar RRULE, which is what the export in
-- `/api/bookings/[id]/calendar` emits. That is deliberate — a recurrence model
-- richer than RRULE would describe agreements we could not hand to a calendar.
--
-- Constraints, because the action layer is not the boundary:
--   * weekdays must be 0–6, non-empty when present, and free of duplicates;
--   * a recurrence requires a start date to recur from;
--   * `recurs_until` must not precede `starts_on`.
-- ═════════════════════════════════════════════════════════════════════════════

alter table public.bookings
  add column recurs_weekly_on smallint[],
  add column recurs_until     date;

-- No duplicates: BYDAY=MO,MO is not a thing, and a UI bug producing it would be
-- invisible until someone opened the .ics. This needs `unnest`, which means a
-- subquery, which a CHECK constraint may not contain — so it lives in a function.
-- Safe as an immutable check because it reads only its own argument: it touches
-- no table, so there is no hidden dependency to invalidate the constraint later.
create or replace function public.smallints_are_distinct(a smallint[])
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  -- cardinality(), not array_length(): array_length('{}', 1) is NULL, and a NULL
  -- inside a CHECK reads as "satisfied", so an empty array would slip past.
  select a is null or cardinality(a) = (select count(distinct x) from unnest(a) x);
$$;

-- An empty array is not "no recurrence" — it is a recurrence that never occurs.
-- NULL is the way to say "does not repeat", and only NULL.
alter table public.bookings
  add constraint bookings_recurrence_weekdays_valid check (
    recurs_weekly_on is null
    or (
      cardinality(recurs_weekly_on) between 1 and 7
      and recurs_weekly_on <@ array[0,1,2,3,4,5,6]::smallint[]
      and public.smallints_are_distinct(recurs_weekly_on)
    )
  );

alter table public.bookings
  add constraint bookings_recurrence_needs_start check (
    recurs_weekly_on is null or starts_on is not null
  );

alter table public.bookings
  add constraint bookings_recurrence_until_after_start check (
    recurs_until is null
    or starts_on is null
    or recurs_until >= starts_on
  );

comment on column public.bookings.recurs_weekly_on is
  'Weekly recurrence, 0=Sunday..6=Saturday. NULL means the engagement does not repeat. Maps to an iCalendar RRULE BYDAY list.';
comment on column public.bookings.recurs_until is
  'Last date the weekly pattern applies. NULL with a pattern present means open-ended.';
