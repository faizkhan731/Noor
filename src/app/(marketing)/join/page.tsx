import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, BookOpen, Check, GraduationCap, ShieldCheck } from 'lucide-react';

import { siteConfig } from '@/config/site';
import { Band } from '@/features/marketing/components/page-kit';
import { PageHeader } from '@/shared/layout/page-header';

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
 * Fully static: no session, no search params, so it prerenders into the shell.
 */
export default function JoinPage() {
  return (
    <>
      <PageHeader
        overline="Create an account"
        title={`Join ${siteConfig.name}`}
        description="Two doors, one community. Tell us which one is yours and we will set up the rest."
      />

      <Band>
        <div className="flex flex-col items-center gap-10">
          <div className="grid w-full max-w-4xl gap-6 md:grid-cols-2">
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
          </div>

          <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-center text-muted-foreground">
            <ShieldCheck className="size-5 text-primary" aria-hidden="true" />
            No password to remember — we send a six-digit code.
            <Link href="/login" className="font-medium text-primary underline underline-offset-4">
              Already have an account?
            </Link>
          </p>

          <div className="flex max-w-xl flex-col items-center gap-2 text-center">
            <p
              lang="ar"
              dir="rtl"
              className="font-arabic text-3xl leading-normal text-accent-text sm:text-4xl"
            >
              خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ
            </p>
            <p className="text-muted-foreground">
              “The best of you are those who learn the Qur’an and teach it.” — Ṣaḥīḥ al-Bukhārī 5027
            </p>
          </div>
        </div>
      </Band>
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
    <div className="group relative flex h-full flex-col gap-5 rounded-[18px] border border-border bg-surface p-7 transition-[border-color,box-shadow] duration-200 hover:border-primary hover:shadow-md sm:p-9">
      <span className="grid size-14 place-items-center rounded-2xl bg-primary-subtle text-primary">
        {icon}
      </span>
      <div className="flex flex-col gap-1.5">
        <span className="type-overline">{eyebrow}</span>
        {/* The heading is the accessible name of the one link on this card, and
            the pseudo-element stretches it over the whole surface — one tab stop. */}
        <h2 className="font-display text-[28px] leading-tight font-medium tracking-[-0.01em] text-heading">
          <Link
            href={href}
            className="rounded-sm after:absolute after:inset-0 after:rounded-[18px] after:content-[''] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--focus-ring)]"
          >
            {title}
          </Link>
        </h2>
        <p className="text-muted-foreground">{subtitle}</p>
      </div>
      <ul className="flex flex-col gap-3 text-subtle-foreground">
        {points.map((point) => (
          <li key={point} className="flex items-start gap-3">
            <Check className="mt-1.5 size-5 shrink-0 text-primary" aria-hidden="true" />
            {point}
          </li>
        ))}
      </ul>
      <span className="mt-auto flex items-center gap-2 pt-2 text-lg font-semibold text-primary">
        Continue
        <ArrowRight
          className="size-5 transition-transform duration-300 group-hover:translate-x-1 motion-reduce:transition-none rtl:-scale-x-100"
          aria-hidden="true"
        />
      </span>
    </div>
  );
}
