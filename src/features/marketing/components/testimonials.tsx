import { getTestimonials } from '@/features/scholars/queries';
import { Band, H2, Lede } from './page-kit';
import { StarRating } from '@/shared/ui/star-rating';

/** "Fatima S." → "FS". Decorative only; the name itself is real text beside it. */
function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export async function Testimonials() {
  const testimonials = await getTestimonials(3);

  /*
    Nothing to quote means no section, matching `FeaturedScholars`.

    This rendered the overline, the title and the description above an **empty
    `<ul>`** — so a fresh deployment, or a failed query (`getTestimonials()` logs and
    swallows), put "Why people use Noor" on the home page with nothing under it. A
    heading that promises evidence and shows none is worse than the absence of the
    heading, and it is worse than what the sibling section already did.

    `/admin/testimonials` tells an administrator that "the home page hides the whole
    section when there is nothing to show, so an empty list is safe rather than
    broken". That sentence was true of the intent and false of the code until now.
  */
  if (testimonials.length === 0) return null;

  const [lead, ...rest] = testimonials;

  return (
    <Band tone="sunken">
      <div className="flex flex-col gap-10">
        <div className="flex flex-col gap-4">
          <H2>Why people use Noor</H2>
          <Lede>
            Curated with permission. Testimonials are separate from booking reviews, which can only
            come from completed engagements.
          </Lede>
        </div>
        {/*
        Editorial quotes: the words are the subject, set on the display face. The
        first is the lead, set large across three of five columns; the rest stack
        beside it. No pattern behind the copy — a quote is body text, Zone 3.
      */}
        <ul className="grid gap-5 lg:grid-cols-5 lg:gap-6">
          <li className={rest.length > 0 ? 'lg:col-span-3' : 'lg:col-span-5'}>
            <Quote t={lead!} lead />
          </li>
          {rest.length > 0 && (
            <li className="lg:col-span-2">
              <ul className="flex h-full flex-col gap-5 lg:gap-6">
                {rest.map((t) => (
                  <li key={t.id} className="flex-1">
                    <Quote t={t} />
                  </li>
                ))}
              </ul>
            </li>
          )}
        </ul>
      </div>
    </Band>
  );
}

function Quote({
  t,
  lead = false,
}: {
  t: Awaited<ReturnType<typeof getTestimonials>>[number];
  lead?: boolean;
}) {
  return (
    <figure
      className={`relative flex h-full flex-col gap-6 rounded-[18px] border border-border bg-surface ${lead ? 'p-7 sm:p-12' : 'p-7'}`}
    >
      <div className="flex items-start justify-between gap-4">
        <span
          aria-hidden="true"
          className={`-mb-6 font-display leading-none text-accent-text select-none ${lead ? 'text-8xl' : 'text-7xl'}`}
        >
          &ldquo;
        </span>
        <StarRating value={t.rating} />
      </div>

      <blockquote
        className={`flex-1 font-display leading-relaxed font-medium text-pretty text-heading ${lead ? 'text-2xl sm:text-[34px] sm:leading-snug' : 'text-xl'}`}
      >
        {t.quote}
      </blockquote>

      <figcaption className="flex items-center gap-3 border-t border-border pt-5">
        <span
          aria-hidden="true"
          className="grid size-11 shrink-0 place-items-center rounded-full bg-primary-subtle text-sm font-semibold text-primary-subtle-foreground ring-1 ring-[var(--ornament-gold-line)]"
        >
          {initials(t.authorName)}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="font-medium text-foreground">{t.authorName}</span>
          {(t.authorRole || t.authorCity) && (
            <span className="text-muted-foreground">
              {[t.authorRole, t.authorCity].filter(Boolean).join(' · ')}
            </span>
          )}
        </span>
      </figcaption>
    </figure>
  );
}
