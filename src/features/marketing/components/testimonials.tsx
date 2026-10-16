import { getTestimonials } from '@/features/scholars/queries';
import { Section } from '@/shared/layout/section';
import { Stagger } from '@/shared/motion/stagger';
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

  return (
    <Section
      tone="tint"
      overline="From the community"
      title="Why people use Noor"
      description="Curated with permission. Testimonials are separate from booking reviews, which can only come from completed engagements."
      rule="ornament"
    >
      {/*
        Editorial quotes: the words are the subject, set on the display face, with
        an oversized gold mark as the only flourish. No pattern behind the copy —
        a quote is body text, and body text is Zone 3.
      */}
      <Stagger
        as="ul"
        itemAs="li"
        gap={0.1}
        className="grid gap-6 md:grid-cols-3"
        itemClassName="h-full"
      >
        {testimonials.map((t) => (
          <figure
            key={t.id}
            className="relative flex h-full lift flex-col gap-6 rounded-2xl border border-border bg-surface p-7 shadow-md sm:p-8"
          >
            <div className="flex items-start justify-between gap-4">
              <span
                aria-hidden="true"
                className="-mb-6 font-display text-7xl leading-none text-accent-text select-none"
              >
                &ldquo;
              </span>
              <StarRating value={t.rating} />
            </div>

            <blockquote className="flex-1 font-display text-lg leading-relaxed text-pretty text-foreground sm:text-xl">
              {t.quote}
            </blockquote>

            <figcaption className="flex items-center gap-3 border-t border-border pt-5">
              <span
                aria-hidden="true"
                className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-subtle text-sm font-semibold text-primary-subtle-foreground ring-1 ring-[var(--ornament-gold-line)]"
              >
                {initials(t.authorName)}
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="font-medium text-foreground">{t.authorName}</span>
                {(t.authorRole || t.authorCity) && (
                  <span className="text-sm text-muted-foreground">
                    {[t.authorRole, t.authorCity].filter(Boolean).join(' · ')}
                  </span>
                )}
              </span>
            </figcaption>
          </figure>
        ))}
      </Stagger>
    </Section>
  );
}
