'use client';

import { useEffect, useRef } from 'react';

import { useResilientRouter } from '@/shared/navigation/resilient-router';

import { KEYS, splitBudget } from '../search-params';

/**
 * Progressive enhancement for the filter form.
 *
 * The form works before hydration and without the JS bundle: it is a real
 * `<form method="get" action="/scholars">` with an Apply button, and the server
 * parses everything it submits — including the combined `budget` field. (It does
 * not help a browser with JavaScript disabled outright: the results it sits in
 * stream behind Suspense and are revealed by an inline script. See
 * `filter-panel.tsx`.) This component upgrades it to apply-on-change with a
 * client-side transition, so filtering does not reload the page or lose scroll
 * position.
 *
 * It also marks the form `data-enhanced`, which is what hides the now-redundant
 * Apply button via CSS — the button stays visible for anyone without JS.
 *
 * The navigation goes through `useResilientRouter` rather than `useRouter`
 * because a programmatic push on Next 16.2.12 silently fails to commit on
 * roughly one attempt in eight — measured, see the module for the numbers — and
 * a filter that does nothing when you tick it is the worst possible failure on
 * the discovery path. The fallback is a document navigation to the same URL,
 * which is precisely what this form does unenhanced.
 */
export function AutoSubmit() {
  const router = useResilientRouter();
  const anchor = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const form = anchor.current?.closest('form');
    if (!form) return;

    form.dataset.enhanced = 'true';

    const onChange = () => {
      const data = new FormData(form);
      const params = new URLSearchParams();

      for (const [key, value] of data.entries()) {
        if (typeof value !== 'string' || value === '') continue;
        // The budget control carries "<period>:<amount>" in one field so the two
        // can never be separated in the UI; the URL keeps them as two keys.
        if (key === KEYS.budget) {
          const budget = splitBudget(value);
          if (budget) {
            params.set(KEYS.ratePeriod, budget.period);
            params.set(KEYS.maxRate, budget.amount);
          }
          continue;
        }
        params.append(key, value);
      }

      // Any filter change resets pagination — landing on page 7 of a two-page
      // result set is the classic faceted-search bug.
      params.delete('page');

      const qs = params.toString();
      router.push(`/scholars${qs ? `?${qs}` : ''}`, { scroll: false });
    };

    form.addEventListener('change', onChange);
    return () => {
      form.removeEventListener('change', onChange);
      delete form.dataset.enhanced;
    };
  }, [router]);

  return <span ref={anchor} hidden aria-hidden="true" />;
}
