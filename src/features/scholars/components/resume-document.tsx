import { CalendarDays, GraduationCap, Languages, MapPin } from 'lucide-react';

import { SCHOLAR_TITLES, siteConfig } from '@/config/site';
import { formatSalaryRange } from '@/lib/format/money';
import { GoldRule } from '@/shared/islamic/gold-rule';
import type { ScholarProfile } from '../profile-queries';
import { PrintedOn } from './printed-on';

const TITLE_LABEL = new Map(SCHOLAR_TITLES.map((t) => [t.value, t.label]));
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const VERIFICATION_COPY: Record<string, string> = {
  unverified: 'Documents not yet verified by Noor',
  email_verified: 'Email confirmed',
  document_verified: 'Certificates checked by Noor',
  institution_endorsed: 'Endorsed by an institution in Noor’s registry',
};

function formatTime(t: string): string {
  const [h = '0', m = '00'] = t.split(':');
  const hour = Number(h);
  const suffix = hour >= 12 ? 'pm' : 'am';
  return `${hour % 12 === 0 ? 12 : hour % 12}:${m} ${suffix}`;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="break-inside-avoid">
      <h2 className="type-overline">{title}</h2>
      <GoldRule className="mt-2 mb-4 max-w-24" />
      {children}
    </section>
  );
}

/**
 * A scholar's résumé, laid out as a document.
 *
 * **There is no PDF library here, deliberately.** This renders as HTML and the
 * browser's own print pipeline produces the PDF. That buys three things a
 * server-side renderer would have cost us: correct Arabic shaping (text shaping
 * is the browser's job, and `@react-pdf/renderer` does not do it — an Arabic
 * name comes out disconnected and reversed); the real design tokens rather than
 * a second, drifting stylesheet; and no new dependency on the server.
 *
 * The trade is that the reader takes one extra step (Print → Save as PDF). Worth
 * it — a résumé with a mangled name is not worth saving.
 *
 * Contact details are absent by construction: `ScholarProfile` comes from the
 * public RPC, whose return type cannot contain a phone or an email (PRD TS-1).
 */
export function ResumeDocument({ scholar }: { scholar: ScholarProfile }) {
  const place = [scholar.cityName, scholar.stateName, scholar.countryName]
    .filter(Boolean)
    .join(', ');

  const titles = scholar.titles.map((t) => TITLE_LABEL.get(t) ?? t).filter(Boolean);

  return (
    /* On screen it reads as a sheet of paper on the page — border, elevation,
       generous margins. Every one of those is dropped for print, where the
       paper is real and a drawn edge would print as a box around the page. */
    <article className="mx-auto flex max-w-[210mm] flex-col gap-8 rounded-2xl border border-border bg-surface p-6 text-foreground shadow-lg sm:p-12 print:gap-6 print:rounded-none print:border-0 print:p-0 print:shadow-none">
      <header className="flex flex-col gap-3">
        <p className="flex items-center justify-between gap-4 border-b border-[var(--ornament-gold-line)] pb-3 type-overline">
          <span>Scholar résumé</span>
          <span>{siteConfig.name}</span>
        </p>
        <h1 className="type-h1">{scholar.fullName}</h1>
        {titles.length > 0 && <p className="text-subtle-foreground">{titles.join(' · ')}</p>}
        {scholar.headline && (
          <p className="text-pretty text-subtle-foreground">{scholar.headline}</p>
        )}

        <dl className="flex flex-wrap gap-x-6 gap-y-1.5 text-sm text-muted-foreground">
          {place && (
            <div className="flex items-center gap-1.5">
              <MapPin className="size-3.5" aria-hidden="true" />
              <dt className="sr-only">Based in</dt>
              <dd>{place}</dd>
            </div>
          )}
          {scholar.yearsExperience != null && (
            <div>
              <dt className="sr-only">Experience</dt>
              <dd>
                {scholar.yearsExperience} year{scholar.yearsExperience === 1 ? '' : 's'} teaching
              </dd>
            </div>
          )}
          {scholar.ratingCount > 0 && (
            <div>
              <dt className="sr-only">Rating</dt>
              <dd data-tabular>
                {scholar.ratingAvg.toFixed(1)} from {scholar.ratingCount} review
                {scholar.ratingCount === 1 ? '' : 's'}
              </dd>
            </div>
          )}
          {scholar.completedBookings > 0 && (
            <div>
              <dt className="sr-only">Completed engagements</dt>
              <dd data-tabular>{scholar.completedBookings} completed via Noor</dd>
            </div>
          )}
        </dl>

        {/*
          PRD TS-8: the badge states what was checked and when, never a bare
          "verified". A résumé outlives the check that produced it.
        */}
        <p className="text-sm text-muted-foreground">
          <span className="font-medium text-foreground">
            {VERIFICATION_COPY[scholar.verificationLevel] ?? VERIFICATION_COPY.unverified}
          </span>
          {scholar.verifiedAt && (
            <> · last checked {new Date(scholar.verifiedAt).toISOString().slice(0, 10)}</>
          )}
        </p>
      </header>

      {scholar.bio && (
        <Section title="About">
          <div className="flex flex-col gap-3 leading-relaxed text-subtle-foreground">
            {scholar.bio.split(/\n{2,}/).map((para, i) => (
              <p key={i} className="text-pretty">
                {para}
              </p>
            ))}
          </div>
        </Section>
      )}

      {scholar.institutions.length > 0 && (
        <Section title="Credentials">
          <ul className="flex flex-col gap-3">
            {scholar.institutions.map((inst) => (
              <li key={inst.id} className="flex break-inside-avoid items-start gap-3">
                <GraduationCap
                  className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-medium">{inst.credential ?? inst.kind ?? 'Studied'}</p>
                  <p className="text-sm text-muted-foreground">
                    {inst.name}
                    {inst.fromYear && (
                      <>
                        {' · '}
                        {inst.fromYear}
                        {inst.toYear ? `–${inst.toYear}` : ''}
                      </>
                    )}
                    {inst.isRegistryVerified && <> · in Noor’s registry</>}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {scholar.services.length > 0 && (
        <Section title="Services">
          <ul className="flex flex-col gap-2.5">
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
                  className="flex break-inside-avoid flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-border pb-2.5 last:border-b-0"
                >
                  <span className="font-medium">{s.name}</span>
                  <span className="text-sm text-muted-foreground">
                    {s.mode === 'both'
                      ? 'Online & in person'
                      : s.mode === 'online'
                        ? 'Online'
                        : 'In person'}
                    {rate ? ` · ${rate}` : ' · rate on request'}
                  </span>
                </li>
              );
            })}
          </ul>
        </Section>
      )}

      {scholar.languages.length > 0 && (
        <Section title="Languages">
          <p className="flex items-center gap-2 text-subtle-foreground">
            <Languages className="size-4 text-muted-foreground" aria-hidden="true" />
            {scholar.languages.map((l) => `${l.name} (${l.level})`).join(' · ')}
          </p>
        </Section>
      )}

      {scholar.availability.length > 0 && (
        <Section title="Availability">
          <ul className="flex flex-col gap-1.5 text-sm">
            {scholar.availability.map((a, i) => (
              <li key={i} className="flex items-center gap-3">
                <CalendarDays className="size-3.5 text-muted-foreground" aria-hidden="true" />
                <span className="font-medium">{DAYS[a.weekday]}</span>
                <span className="text-muted-foreground">
                  {formatTime(a.startsAt)} – {formatTime(a.endsAt)}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <footer className="mt-2 flex flex-col gap-1.5 border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground">
        <p>
          {siteConfig.url}/scholars/{scholar.slug} — <PrintedOn />
        </p>
        <p>
          Noor reviews the certificates behind the credentials listed here. It does not certify
          religious authority or fitness for any particular role — that judgement stays with the
          reader.
        </p>
      </footer>
    </article>
  );
}
