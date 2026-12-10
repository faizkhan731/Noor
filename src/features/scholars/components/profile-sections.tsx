import Link from 'next/link';
import {
  Check,
  Briefcase,
  Clock,
  Globe,
  GraduationCap,
  Languages,
  MapPin,
  MessageSquareQuote,
  Plane,
  ShieldAlert,
  Star,
  Users,
} from 'lucide-react';
import type { ReactNode } from 'react';

import { SCHOLAR_TITLES, TIMES_OF_DAY, VERIFICATION_LEVELS } from '@/config/site';
import { formatDay, formatDayShort, timeZoneLabel } from '@/lib/format/date';
import { formatSalaryRange } from '@/lib/format/money';
import { cn } from '@/lib/utils/cn';
import { Badge } from '@/shared/ui/badge';
import { Card, CardIcon } from '@/shared/ui/card';
import { StarRating } from '@/shared/ui/star-rating';
import type { ScholarProfile, ScholarReview } from '../profile-queries';

const TITLE_LABEL = new Map(SCHOLAR_TITLES.map((t) => [t.value, t.label]));
const TIME_LABEL = new Map<string, string>(TIMES_OF_DAY.map((t) => [t.value, t.label]));
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** Week order for display. The data is 0 = Sunday; the grid reads Monday-first. */
const WEEK = [1, 2, 3, 4, 5, 6, 0] as const;

const TEACHES_LABEL: Record<string, string> = {
  male: 'Teaches boys and men',
  female: 'Teaches girls and women',
  both: 'Teaches all students',
};

const STUDENTS_LABEL: Record<string, string> = {
  male: 'Boys and men',
  female: 'Girls and women',
  both: 'All students',
};

const MODE_LABEL: Record<string, string> = {
  both: 'Online & in person',
  online: 'Online',
  offline: 'In person',
};

/**
 * One profile section: an anchor, the gold eyebrow, the heading, the body.
 *
 * Built on the shared `SectionHeading` (compact scale, start-aligned) so the
 * profile's sections read as the same family as every Section on the site.
 * The body rises in on scroll — CSS only, so nothing waits on hydration, and
 * content already on screen at load is past its range and never flashes.
 */
function ProfileSection({
  id,
  title,
  children,
  className,
}: {
  id: string;
  /** Kept for call-site stability; v3 sections carry no overline. */
  overline?: string;
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={cn('scroll-mt-28', className)}>
      <h2 id={`${id}-title`} className="mb-4 type-h2 text-heading">
        {title}
      </h2>
      <div>{children}</div>
    </section>
  );
}

/** Formats "17:00:00" as "5:00 pm" without pulling in a date library. */
function formatTime(t: string): string {
  const [h = '0', m = '00'] = t.split(':');
  const hour = Number(h);
  const suffix = hour >= 12 ? 'pm' : 'am';
  const display = hour % 12 === 0 ? 12 : hour % 12;
  return `${display}:${m} ${suffix}`;
}

export function AboutSection({ scholar }: { scholar: ScholarProfile }) {
  if (!scholar.bio) return null;
  const [lead, ...rest] = scholar.bio.split(/\n{2,}/);

  return (
    <ProfileSection id="about" overline="In their words" title="About">
      <div className="prose-measure flex flex-col gap-4 leading-relaxed text-subtle-foreground">
        {/* The opening paragraph at lede scale — the one most visitors read. */}
        <p className="text-lg leading-relaxed text-pretty text-foreground">{lead}</p>
        {rest.map((para, i) => (
          <p key={i} className="text-pretty">
            {para}
          </p>
        ))}
      </div>
    </ProfileSection>
  );
}

export function CredentialsSection({ scholar }: { scholar: ScholarProfile }) {
  if (scholar.institutions.length === 0) return null;

  return (
    <ProfileSection id="credentials" overline="Training" title="Credentials">
      <Card variant="flat" className="rounded-[var(--radius-xl)]">
        <ul className="divide-y divide-border">
          {scholar.institutions.map((inst) => (
            <li key={inst.id} className="flex items-start gap-4 p-5 sm:p-6">
              <CardIcon className="size-11">
                <GraduationCap />
              </CardIcon>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <p className="font-display text-lg leading-snug">
                    {inst.credential ?? inst.kind ?? 'Studied'}
                  </p>
                  {inst.fromYear && (
                    <p className="text-sm text-muted-foreground" data-tabular>
                      {inst.fromYear}
                      {inst.toYear ? `–${inst.toYear}` : ''}
                    </p>
                  )}
                </div>
                <p className="text-sm text-subtle-foreground">{inst.name}</p>
                {inst.isRegistryVerified && (
                  <Badge variant="gold" className="mt-1.5 self-start">
                    Institution in Noor’s registry
                  </Badge>
                )}
              </div>
            </li>
          ))}
        </ul>
      </Card>
      <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
        Noor reviews the certificates behind these entries. It does not certify religious authority
        or fitness for any particular role — that judgement stays with you.
      </p>
    </ProfileSection>
  );
}

export function ServicesSection({ scholar }: { scholar: ScholarProfile }) {
  if (scholar.services.length === 0) return null;

  const unverifiedForMinors =
    scholar.verificationLevel !== 'document_verified' &&
    scholar.verificationLevel !== 'institution_endorsed';

  return (
    <ProfileSection id="services" title="What they offer">
      <ul className="divide-y divide-border rounded-[var(--radius-xl)] border border-border bg-surface">
        {scholar.services.map((s) => {
          const rate = formatSalaryRange(
            s.rateMinMinor,
            s.rateMaxMinor,
            scholar.salaryCurrency,
            s.ratePeriod,
          );
          return (
            <li
              key={s.id}
              className="flex flex-col gap-2 p-5 sm:flex-row sm:items-start sm:justify-between sm:gap-6 sm:p-6"
            >
              <div className="min-w-0 flex-1">
                <h3 className="text-lg leading-snug font-semibold text-heading">{s.name}</h3>
                <p className="text-base text-muted-foreground">
                  {MODE_LABEL[s.mode] ?? 'In person'} · {TEACHES_LABEL[s.teachesGender]}
                </p>
                {s.notes && <p className="mt-2 text-pretty text-subtle-foreground">{s.notes}</p>}
                {/* PRD TS-2: services involving children require document
                    verification. If this ever renders, the gate has failed
                    upstream and the visitor deserves to know. */}
                {s.involvesMinors && unverifiedForMinors && (
                  <p className="mt-2 flex items-start gap-2 text-base text-[var(--danger-text)]">
                    <ShieldAlert className="mt-1 size-4 shrink-0" aria-hidden="true" />
                    Documents not yet verified — not eligible for work with children.
                  </p>
                )}
              </div>
              <p className="shrink-0 font-display text-xl text-heading sm:text-end sm:text-[1.375rem]">
                <span className="sr-only">Rate: </span>
                {rate ?? <span className="text-subtle-foreground">On request</span>}
              </p>
            </li>
          );
        })}
      </ul>
    </ProfileSection>
  );
}

export function AvailabilitySection({ scholar }: { scholar: ScholarProfile }) {
  if (scholar.availability.length === 0) return null;

  const byDay = new Map<number, { startsAt: string; endsAt: string }[]>();
  for (const a of scholar.availability) {
    byDay.set(a.weekday, [...(byDay.get(a.weekday) ?? []), a]);
  }
  for (const windows of byDay.values())
    windows.sort((x, y) => x.startsAt.localeCompare(y.startsAt));

  /*
    The zone the hours were entered in, from the row rather than from a constant.

    This paragraph said "Times shown in India Standard Time" unconditionally while
    `availability_rules.timezone` sat in the table unread — so a teacher in Dubai or
    Toronto had their hours presented as Indian time on the page a parent uses to
    decide when to ask for a lesson. Grouped rules share a window and in practice a
    zone; if a scholar somehow holds two, the distinct set is named rather than one
    of them being picked silently.
  */
  const zones = [...new Set(scholar.availability.map((a) => a.timeZone))];
  const zoneLabel = zones.map((z) => timeZoneLabel(z)).join(' and ');

  return (
    <ProfileSection id="availability" overline="When" title="Availability">
      {/* A week at a glance: seven columns from `sm:`, a list of rows below it.
          Each day is one list item whose text reads whole to a screen reader
          ("Monday, 10:00 am – 1:00 pm"), so the grid is presentation only. */}
      <ul className="grid gap-2 sm:grid-cols-7">
        {WEEK.map((d) => {
          const windows = byDay.get(d);
          return (
            <li
              key={d}
              className={cn(
                'flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm',
                'sm:flex-col sm:items-stretch sm:justify-start sm:gap-2 sm:px-2.5 sm:py-3 sm:text-center',
                windows
                  ? 'border-primary/25 bg-primary-subtle text-primary-subtle-foreground'
                  : 'border-border bg-surface-sunken text-muted-foreground',
              )}
            >
              <span className="font-semibold">
                <span className="sm:sr-only">{DAYS[d]}</span>
                <span className="hidden sm:inline" aria-hidden="true">
                  {DAYS[d]!.slice(0, 3)}
                </span>
              </span>
              {windows ? (
                <span className="flex flex-col gap-1 text-end sm:text-center" data-tabular>
                  {windows.map((w) => (
                    <span key={w.startsAt} className="text-xs leading-snug">
                      {formatTime(w.startsAt)} – {formatTime(w.endsAt)}
                    </span>
                  ))}
                </span>
              ) : (
                <span className="text-xs">Not listed</span>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-4 flex items-start gap-2 text-sm text-muted-foreground">
        <Clock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        Times shown in {zoneLabel}. Specific dates are confirmed with the scholar directly.
      </p>
    </ProfileSection>
  );
}

export function ReviewsSection({
  scholar,
  reviews,
  renderReport,
}: {
  scholar: ScholarProfile;
  reviews: ScholarReview[];
  /**
   * The per-review report affordance (PRD TS-5), injected rather than imported.
   *
   * A slot because `features/moderation` is a sibling slice and this one may not
   * import it — the wiring belongs to the route that already owns both. Same
   * pattern as `SiteHeader`'s `account` slot, and for the same reason.
   */
  renderReport?: (reviewId: string) => React.ReactNode;
}) {
  return (
    <ProfileSection id="reviews" overline="From completed bookings" title="Reviews">
      {reviews.length === 0 ? (
        <Card variant="flat" className="flex items-start gap-4 bg-surface-sunken p-6">
          <CardIcon className="bg-surface">
            <MessageSquareQuote />
          </CardIcon>
          <div className="flex flex-col gap-1.5">
            <p className="font-medium text-foreground">No reviews yet</p>
            <p className="text-sm leading-relaxed text-muted-foreground">
              A review on Noor can only be written by someone whose booking the platform saw through
              to completion — so a new profile has none, and that is the honest state rather than a
              gap we would fill with anything else.
            </p>
          </div>
        </Card>
      ) : (
        <>
          {/* The aggregate, stated as a number. Not <StarRating>, which draws
              whole stars and would name "4.6" as "5 out of 5". */}
          {scholar.ratingCount > 0 && (
            <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-1">
              <p className="flex items-baseline gap-2">
                <span className="font-display text-4xl leading-none" data-tabular>
                  {scholar.ratingAvg.toFixed(1)}
                </span>
                <span className="text-sm text-muted-foreground">out of 5</span>
              </p>
              <Star
                className="size-5 fill-[var(--color-gold-500)] text-[var(--color-gold-600)]"
                aria-hidden="true"
              />
              <p className="text-sm text-muted-foreground" data-tabular>
                from {scholar.ratingCount} {scholar.ratingCount === 1 ? 'review' : 'reviews'}, each
                tied to a completed booking
              </p>
            </div>
          )}

          <ul className="flex flex-col gap-4">
            {reviews.map((r) => (
              <li key={r.id}>
                <Card className="flex flex-col gap-3 p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {/*
                      A name is not a status.

                      This was `<Badge variant="success">{r.authorName}</Badge>` — a
                      green pill around a person's name, which reads as "verified
                      reviewer", a claim the product does not make about anybody. The
                      claim it *does* make is true of every review here and is now
                      said in words: a review can only be written by someone whose
                      booking Noor saw through to completion, which is enforced by the
                      `reviews_insert_completed_booking` policy rather than by
                      moderation.

                      The date is rendered for the first time. `createdAt` has been on
                      the view-model since M6 and was never shown, so a reader could
                      not tell a review written last week from one written in 2024 —
                      and recency is most of what a review is worth.
                    */}
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <StarRating value={r.rating} starClassName="size-4" />
                      <span className="text-sm font-medium text-foreground">{r.authorName}</span>
                      <Badge variant="success" size="sm">
                        Verified booking
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {formatDay(r.createdAt)}
                      </span>
                    </div>
                    {renderReport?.(r.id)}
                  </div>
                  {r.title && <p className="font-display text-lg leading-snug">{r.title}</p>}
                  {r.body && (
                    <p className="leading-relaxed text-pretty text-subtle-foreground">{r.body}</p>
                  )}
                  {r.scholarReply && (
                    <div className="mt-1 rounded-lg border-s-2 border-[var(--ornament-gold-line)] bg-surface-sunken p-4">
                      <p className="text-xs font-semibold text-foreground">
                        Reply from {scholar.fullName}
                      </p>
                      <p className="mt-1 text-sm leading-relaxed text-subtle-foreground">
                        {r.scholarReply}
                      </p>
                    </div>
                  )}
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}
    </ProfileSection>
  );
}

/**
 * The facts a visitor opens a profile to check, as a grid of icon tiles.
 *
 * Moved out of the enquiry card into the main column: the card is sticky, and a
 * sticky panel taller than the viewport cannot show its own bottom — the facts
 * were pushing the Send button off a laptop screen.
 */
export function AtAGlance({ scholar }: { scholar: ScholarProfile }) {
  const facts: { icon: typeof MapPin; label: string; value: string }[] = [];

  if (scholar.cityName) {
    facts.push({
      icon: MapPin,
      label: 'Based in',
      value: [scholar.cityName, scholar.stateName].filter(Boolean).join(', '),
    });
  }
  if (scholar.languages.length > 0) {
    facts.push({
      icon: Languages,
      label: 'Languages',
      value: scholar.languages.map((l) => l.name).join(', '),
    });
  }
  facts.push({
    icon: scholar.teachesOnline ? Globe : Users,
    label: 'Format',
    value:
      scholar.teachesOnline && scholar.teachesOffline
        ? 'Online and in person'
        : scholar.teachesOnline
          ? 'Online'
          : 'In person',
  });
  facts.push({
    icon: Users,
    label: 'Students',
    value: STUDENTS_LABEL[scholar.teachesGender] ?? 'All students',
  });
  if (scholar.availableTimes.length > 0) {
    const times = scholar.availableTimes.map((t) => TIME_LABEL.get(t) ?? t).join(', ');
    facts.push({
      icon: Clock,
      label: 'Usually available',
      value: times.charAt(0).toUpperCase() + times.slice(1).toLowerCase(),
    });
  }
  if (scholar.yearsExperience != null) {
    facts.push({
      icon: Briefcase,
      label: 'Experience',
      value: `${scholar.yearsExperience} ${scholar.yearsExperience === 1 ? 'year' : 'years'}`,
    });
  }
  // Surfaced here rather than buried in services: this is the single question a
  // masjid committee opens a profile to answer.
  if (scholar.doesImamat) {
    facts.push({ icon: Users, label: 'Imamat', value: 'Available to lead prayer' });
  }
  if (scholar.canRelocate) {
    facts.push({ icon: Plane, label: 'Relocation', value: 'Open to relocating' });
  }

  return (
    <section aria-labelledby="glance-title">
      <h2 id="glance-title" className="sr-only">
        At a glance
      </h2>
      <dl className="grid gap-px overflow-hidden rounded-[var(--radius-xl)] border border-border bg-border sm:grid-cols-2">
        {facts.map((f) => (
          /* A <dl> item may hold only <dt>/<dd>, so the icon tile lives
             inside the <dt> (positioned into the gutter) rather than beside it. */
          <div
            key={f.label}
            className="relative min-h-[4.25rem] bg-surface py-4 ps-16 pe-4 sm:last:odd:col-span-2"
          >
            <dt className="text-sm text-muted-foreground">
              <span
                aria-hidden="true"
                className="absolute start-4 top-4 grid size-9 place-items-center rounded-lg bg-primary-subtle text-primary-subtle-foreground"
              >
                <f.icon className="size-4" />
              </span>
              {f.label}
            </dt>
            <dd className="text-base font-medium text-foreground">{f.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function TitlePills({ titles }: { titles: ScholarProfile['titles'] }) {
  if (titles.length === 0) return null;
  return (
    <ul className="flex flex-wrap justify-center gap-1.5" aria-label="Titles held">
      {titles.map((t) => (
        <li key={t}>
          <Badge variant="primary" size="lg">
            {TITLE_LABEL.get(t) ?? t}
          </Badge>
        </li>
      ))}
    </ul>
  );
}

export function SchoolOfThought({ scholar }: { scholar: ScholarProfile }) {
  if (!scholar.maslak && !scholar.fiqhMadhhab) return null;
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border bg-surface-sunken p-5">
      <p className="type-overline">Self-declared</p>
      <p className="font-display text-lg text-foreground">
        {[scholar.maslak && cap(scholar.maslak), scholar.fiqhMadhhab && cap(scholar.fiqhMadhhab)]
          .filter(Boolean)
          .join(' · ')}
      </p>
      <p className="text-xs leading-relaxed text-muted-foreground">
        Stated by the scholar so you can find someone your community follows. Noor takes no position
        and never uses this to order results.{' '}
        <Link href="/about" className="font-medium text-foreground underline underline-offset-2">
          Why
        </Link>
      </p>
    </div>
  );
}

/**
 * The verification ledger: what Noor checked, step by step, and what it did not.
 *
 * Derived from the one `verification_level` the database holds (the levels are a
 * ladder: each implies the ones below it), so the list can never claim a check
 * the badge does not. Unchecked rows are shown as unchecked rather than hidden —
 * an absence a visitor can see is more honest than a short list of good news
 * (PRD TS-8). The only date is the decision's own, `verified_at`.
 */
export function VerificationLedger({ scholar }: { scholar: ScholarProfile }) {
  const rank = VERIFICATION_LEVELS[scholar.verificationLevel].rank;
  const steps = [
    { rank: 1, label: 'Email address', done: 'Confirmed', todo: 'Not confirmed' },
    { rank: 2, label: 'Government ID', done: 'Reviewed by Noor', todo: 'Not reviewed' },
    {
      rank: 3,
      label: 'Credential certificates',
      done: 'Checked against the issuing institution',
      todo: 'Not yet checked',
    },
    {
      rank: 4,
      label: 'Institution confirmation',
      done: 'Confirmed directly by the institution',
      todo: 'Not requested',
    },
  ];
  const decided = scholar.verifiedAt ? formatDayShort(scholar.verifiedAt) : null;

  return (
    <section aria-labelledby="ledger-title">
      <h2 id="ledger-title" className="type-h2 text-heading">
        What Noor checked
      </h2>
      {decided && (
        <p className="mt-1 text-base text-muted-foreground" data-tabular>
          Last reviewed {decided}
        </p>
      )}
      <ul className="mt-3 divide-y divide-border">
        {steps.map((st) => {
          const ok = rank >= st.rank;
          return (
            <li key={st.label} className="flex items-start gap-4 py-4">
              <span
                aria-hidden="true"
                className={cn(
                  'mt-0.5 grid size-7 shrink-0 place-items-center rounded-full',
                  ok
                    ? 'bg-primary text-primary-foreground'
                    : 'border-2 border-border-strong bg-surface',
                )}
              >
                {ok && <Check className="size-4" strokeWidth={3} />}
              </span>
              <p className="flex flex-col">
                <span className={cn('font-semibold', ok ? 'text-heading' : 'text-muted-foreground')}>
                  {st.label}
                </span>
                <span className="text-base text-muted-foreground">
                  <span className="sr-only">{ok ? 'Done: ' : 'Not done: '}</span>
                  {ok ? st.done : st.todo}
                </span>
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The Arabic form of a title, for the gold accent word beside the name. */
const TITLE_ARABIC: Record<string, string> = {
  hafiz: 'حافظ',
  qari: 'قارئ',
  alim: 'عالم',
  maulana: 'مولانا',
  mufti: 'مفتي',
  imam: 'إمام',
  teacher: 'مُعلِّم',
};

/**
 * The accent word (ADR-013): the scholar's first-listed title in Amiri gold.
 * Decorative — the English title pill and the name carry the meaning — so it is
 * `aria-hidden`, and absent when no title maps.
 */
export function TitleArabic({ titles }: { titles: ScholarProfile['titles'] }) {
  const word = titles.map((t) => TITLE_ARABIC[t]).find(Boolean);
  if (!word) return null;
  return (
    <span
      lang="ar"
      dir="rtl"
      aria-hidden="true"
      className="hidden shrink-0 font-arabic text-7xl leading-tight text-[var(--color-gold-600)] lg:block xl:text-8xl"
    >
      {word}
    </span>
  );
}
