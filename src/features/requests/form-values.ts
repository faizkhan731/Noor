import type { NeedType, RequestAudience, TimeOfDay } from '@/config/site';

/**
 * The composer's form shape, and its empty value.
 *
 * These live here rather than beside `RequestForm` for a reason that cost a
 * broken page to find: **a plain constant exported from a `'use client'` module
 * is not a plain constant on the server.** Next turns every export of a client
 * module into a client reference, so a server component doing
 * `{ ...EMPTY_REQUEST, cityId }` spreads a proxy — `needs` came back `undefined`
 * and `/dashboard/my-requests/new` died on `v.needs.includes(...)` inside a
 * `.map`, with nothing but a digest in the log.
 *
 * It typechecks, it builds, and it 500s at runtime. Anything a server component
 * needs to *read* belongs in a module with no `'use client'` at the top.
 *
 * Everything is a string because these are form-control values; the numbers are
 * parsed once, on submit.
 */
export type RequestFormValues = {
  title: string;
  needs: NeedType[];
  audience: RequestAudience;
  mode: 'online' | 'offline' | 'both';
  times: TimeOfDay[];
  learnerCount: string;
  learnerGender: '' | 'male' | 'female' | 'both';
  cityId: string;
  budgetMin: string;
  budgetMax: string;
  budgetPeriod: 'hour' | 'session' | 'day' | 'month' | 'event';
  notes: string;
};

export const EMPTY_REQUEST: RequestFormValues = {
  title: '',
  needs: [],
  audience: 'myself',
  mode: 'online',
  times: [],
  learnerCount: '',
  learnerGender: '',
  cityId: '',
  budgetMin: '',
  budgetMax: '',
  budgetPeriod: 'month',
  notes: '',
};
