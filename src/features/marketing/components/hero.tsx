import Link from 'next/link';

import { ArchPhoto } from '@/shared/islamic/arch-photo';
import { Container } from '@/shared/layout/container';
import { HeroSearch } from './hero-search';

/**
 * "Or start with" shortcuts. Every href is an existing search URL; the Arabic is
 * decoration beside an English label that carries the meaning.
 */
const PICKS = [
  { ar: 'حفظ', label: 'Hifz for my child', href: '/scholars?service=hifz-revision' },
  { ar: 'تراويح', label: 'Tarawih imam', href: '/scholars?service=tarawih' },
  { ar: 'نكاح', label: 'Nikah officiant', href: '/scholars?service=nikah' },
];

/**
 * The home hero (ADR-013, redesign v3): greeting, one headline, the search card
 * (a plain GET form, works before hydration), three shortcuts, and the one
 * pointed-arch photograph of the page. No ornament sits behind any copy.
 */
export function Hero() {
  return (
    <section className="pt-8 pb-16 sm:pb-20">
      <Container className="flex flex-wrap items-center gap-10 lg:gap-14">
        <div className="flex min-w-0 flex-[1_1_34rem] flex-col gap-7">
          <p
            lang="ar"
            dir="rtl"
            className="self-start font-arabic text-[34px] leading-[1.4] text-accent-text"
          >
            السلام عليكم
          </p>
          <h1 className="font-display text-[40px] leading-[1.06] font-medium tracking-[-0.02em] text-balance text-heading sm:text-6xl lg:text-[66px] lg:leading-[1.04]">
            Find a teacher or imam you can trust.
          </h1>
          <p className="max-w-[34rem] text-lg leading-relaxed text-subtle-foreground sm:text-[21px]">
            Every certificate is checked by a person at Noor. Your phone number stays private until
            the scholar says yes.
          </p>

          <HeroSearch />

          <div className="flex flex-col gap-3">
            <p className="text-[15px] font-semibold text-muted-foreground">Or start with</p>
            <ul className="flex flex-wrap gap-3">
              {PICKS.map((p) => (
                <li key={p.href} className="max-sm:w-full">
                  <Link
                    href={p.href}
                    prefetch={false}
                    className="flex min-h-16 items-center gap-3.5 rounded-[14px] border-[1.5px] border-border-strong bg-surface px-5 py-2 text-[17px] font-semibold text-foreground transition-colors hover:border-[var(--color-gold-600)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                  >
                    <span
                      lang="ar"
                      dir="rtl"
                      aria-hidden="true"
                      className="font-arabic text-[28px] leading-none text-accent-text"
                    >
                      {p.ar}
                    </span>
                    {p.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mx-auto w-full max-w-[350px] flex-[1_1_20rem] lg:max-w-[460px]">
          <ArchPhoto
            src="/images/madinah-nabawi.jpg"
            alt="Masjid an-Nabawi in Madinah at dusk"
            width={460}
            height={600}
            priority
            sizes="(min-width: 1024px) 460px, 350px"
          />
        </div>
      </Container>
    </section>
  );
}
