import { cacheLife } from 'next/cache';
import { getPrayerCities } from './prayer/queries';
import { ArabicQuote } from '@/shared/islamic/arabic-quote';
import { CrescentMark } from '@/shared/islamic/crescent-mark';
import { Section } from '@/shared/layout/section';
import { Card, CardContent, CardIcon } from '@/shared/ui/card';
import { HijriDate } from './hijri-date';
import { PrayerWidget, type PrayerCity } from './prayer/prayer-widget';
import { quoteForDay } from './quotes';
import { RamadanCountdown } from './ramadan-countdown';

/**
 * The daily companion strip: prayer times, the Hijri date, Ramadan, and an āyah.
 *
 * These are the "bonus" features from the brief, and they earn their place by
 * giving a reason to come back on a day when nobody is hiring anyone. They sit
 * below the marketplace content, not above it — the product is a trust rail
 * first.*/
export function CompanionSection() {
  return (
    <Section
      tone="sunken"
      overline="Every day"
      title="A companion, not only a directory"
      description="Prayer times for your city, today’s Hijri date, and an āyah to carry with you — a reason to come back on a day you are not hiring anyone."
    >
      <CompanionCards cityLimit={40} />
    </Section>
  );
}

/**
 * The cached half. The heading above is static and prerenders with the shell;
 * only what depends on the day (the āyah, the city list) sits in the cache
 * scope, revalidated hourly.
 */
async function CompanionCards({ cityLimit }: { cityLimit: number }) {
  'use cache';
  cacheLife('hours');
  // Real coordinates, from PostGIS. Cities without a stored position are
  // excluded by the RPC rather than defaulted — a fallback of 0,0 would compute
  // times for the Gulf of Guinea and present them as local.
  const prayerCities: PrayerCity[] = await getPrayerCities(cityLimit);

  const quote = quoteForDay(new Date());

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
      <Card variant="elevated" className="reveal-on-scroll">
        <CardContent className="flex h-full flex-col gap-6 p-7 sm:p-8">
          <div className="flex items-start gap-4">
            <CardIcon className="size-12 rounded-full ring-[var(--ornament-gold-line)]">
              <CrescentMark className="text-primary" />
            </CardIcon>
            <div>
              <p className="type-overline">Today</p>
              <HijriDate className="mt-1 font-display text-2xl leading-tight text-foreground" />
            </div>
          </div>
          <RamadanCountdown />
          {/* The prayer card is the taller of the two and the grid stretches
                both. Let the āyah take the slack and sit centred in it, rather
                than leaving a pool of empty card below it. */}
          <div className="flex flex-1 flex-col justify-center rounded-xl bg-tint px-5 py-8">
            <ArabicQuote
              arabic={quote.arabic}
              translation={quote.translation}
              reference={quote.reference}
              size="md"
            />
          </div>
        </CardContent>
      </Card>

      <Card variant="elevated" className="reveal-on-scroll">
        <CardContent className="p-7 sm:p-8">
          <PrayerWidget cities={prayerCities} />
        </CardContent>
      </Card>
    </div>
  );
}
