import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, BookOpen, GraduationCap, ShieldCheck } from 'lucide-react';

import { siteConfig } from '@/config/site';
import { ArabicQuote } from '@/shared/islamic/arabic-quote';
import { Arch } from '@/shared/islamic/arch';
import { CornerOrnaments } from '@/shared/islamic/corner-ornament';
import { GeometricPattern } from '@/shared/islamic/geometric-pattern';
import { MihrabFrame } from '@/shared/islamic/mihrab-frame';
import { OrnamentDivider } from '@/shared/islamic/ornament-divider';
import { Container } from '@/shared/layout/container';
import { Enter } from '@/shared/motion/enter';
import { Card, CardContent } from '@/shared/ui/card';

export const metadata: Metadata = {
  title: 'Create an account',
  description:
    'Join Noor as a teacher — Hafiz, Qari, Alim, Mufti or Imam — or as someone looking for one.',
};

/**
 * The fork in the road, and the reason it is a page rather than a modal.
 *
 * Everything after this point differs by answer: a different form, a different
 * dashboard, a different first task. Asking it *before* the account exists means
 * a teacher's first screen after signing in is their own profile rather than a
 * generic empty state — and it means the question is linkable, so a masjid
 * committee can send someone straight to `/join`.
 *
 * Fully static. It reads no session and no search params, so under Cache
 * Components it prerenders into the shell with no Suspense boundary and no
 * dynamic hole — which is why the two cards animate in on the very first frame (`<Enter>`, CSS).
 */
export default function JoinPage() {
  return (
    <>
      {/* The ink half: the question, on the house's deep surface. Deep bottom
          padding, because the two doors rise over its lower edge. */}
      <section className="grain relative overflow-hidden border-b border-[var(--ornament-gold-line)] surface-ink">
        <GeometricPattern
          motif="rosette8"
          scale={132}
          tone="ink-quiet"
          strokeWidth={1.3}
          fade="vignette"
        />
        <MihrabFrame
          variant="ogee"
          className="inset-x-0 top-0 mx-auto hidden h-full w-[min(44rem,80%)] md:block"
        />
        <CornerOrnaments size={112} tone="ink" className="hidden sm:block" />

        <Container className="relative flex flex-col items-center gap-6 pt-14 pb-40 text-center sm:pt-20 sm:pb-48">
          <Enter step={0}>
            <ArabicQuote
              arabic="خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ"
              translation="The best of you are those who learn the Qur’an and teach it."
              reference="Ṣaḥīḥ al-Bukhārī 5027"
              size="sm"
            />
          </Enter>
          <Enter lcp step={1} as="h1" className="max-w-[18ch] type-display-xl">
            Join <span className="text-gradient-gold">{siteConfig.name}</span>
          </Enter>
          <Enter step={2} as="p" className="type-lede max-w-xl text-subtle-foreground">
            Two doors, one community. Tell us which one is yours and we will set up the rest.
          </Enter>
          <Enter step={3} className="w-full">
            <OrnamentDivider size="sm" />
          </Enter>
        </Container>
      </section>

      {/* The two doors, on the page ground, lifted over the ink. A negative
          margin on in-flow content — not a negative inset on ornament — so the
          document never widens. */}
      <Container className="relative z-10 -mt-28 flex flex-col items-center gap-10 pb-20 sm:-mt-32 sm:pb-28">
        <div className="grid w-full max-w-4xl gap-6 md:grid-cols-2">
          <Enter step={4} className="h-full">
            <ChoiceCard
              href="/signup?role=scholar"
              icon={<BookOpen className="size-7" aria-hidden="true" />}
              eyebrow="For teachers"
              title="I want to teach"
              subtitle="Hafiz · Maulana · Imam · Mufti · Qur’an teacher"
              points={[
                'Build a profile families can find and trust',
                'Get your certificates verified by hand',
                'See what people near you are asking for',
              ]}
            />
          </Enter>

          <Enter step={5} className="h-full">
            <ChoiceCard
              href="/signup?role=seeker"
              icon={<GraduationCap className="size-7" aria-hidden="true" />}
              eyebrow="For families and masjids"
              title="I want to learn or hire"
              subtitle="Qur’an classes · Home tuition · Imam for a masjid"
              points={[
                'Search verified teachers by city, language and maslak',
                'Or post what you need and let teachers come to you',
                'Message inside Noor — your number stays private',
              ]}
            />
          </Enter>
        </div>

        <p className="flex flex-wrap items-center justify-center gap-2 text-center text-sm text-muted-foreground">
          <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
          No password to remember — we send a six-digit code.
          <span className="hidden sm:inline" aria-hidden="true">
            ·
          </span>
          <Link
            href="/login"
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            Already have an account?
          </Link>
        </p>
      </Container>
    </>
  );
}

function ChoiceCard({
  href,
  icon,
  eyebrow,
  title,
  subtitle,
  points,
}: {
  href: string;
  icon: React.ReactNode;
  eyebrow: string;
  title: string;
  subtitle: string;
  points: string[];
}) {
  return (
    <Card variant="raised" interactive className="group h-full">
      <CardContent className="flex h-full flex-col gap-5 p-7 sm:p-9">
        {/* An arch rather than a rounded square: the mask is the house motif, and
            it clips border and shadow, so the tint has to carry the shape. */}
        <Arch
          bordered
          className="grid h-20 w-16 shrink-0 place-items-center bg-primary-subtle text-primary"
        >
          {icon}
        </Arch>

        <div className="flex flex-col gap-1.5">
          <span className="type-overline text-[var(--accent-text)]">{eyebrow}</span>
          {/*
            The heading is the accessible name of the one link on this card, and
            the pseudo-element stretches that link over the whole surface. A
            second <a> here would give the card two tab stops for one
            destination.
          */}
          <h2 className="type-h3">
            <Link href={href} className="after:absolute after:inset-0 after:content-['']">
              {title}
            </Link>
          </h2>
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        </div>

        <ul className="flex flex-col gap-2.5 text-sm leading-relaxed text-subtle-foreground">
          {points.map((point) => (
            <li key={point} className="flex items-start gap-2.5">
              <span
                className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[var(--accent)]"
                aria-hidden="true"
              />
              {point}
            </li>
          ))}
        </ul>

        <span className="mt-auto flex items-center gap-1.5 pt-1 text-sm font-medium text-primary">
          Continue
          <ArrowRight
            className="size-4 transition-transform duration-300 group-hover:translate-x-1 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0 rtl:-scale-x-100 rtl:group-hover:-translate-x-1"
            aria-hidden="true"
          />
        </span>
      </CardContent>
    </Card>
  );
}
