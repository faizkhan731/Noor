'use client';

import { useState, useTransition } from 'react';
import { Eye, EyeOff, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { useResilientRefresh } from '@/shared/navigation/resilient-router';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import { Input, Label, Select, Textarea } from '@/shared/ui/field';
import { StarRating } from '@/shared/ui/star-rating';

import { deleteTestimonial, upsertTestimonial } from '../actions';

/**
 * The view-model this editor takes.
 *
 * Declared here rather than imported from `features/admin/queries`, where the read
 * lives: a feature may not import from a sibling feature, and structural typing
 * means the row that query returns satisfies this without either slice knowing
 * about the other. `app/(admin)` owns the wiring, which is the layer that is
 * allowed to see both.
 */
export type TestimonialView = {
  id: string;
  quote: string;
  authorName: string;
  authorRole: string | null;
  authorCity: string | null;
  rating: number | null;
  isPublished: boolean;
  sortOrder: number;
};

const RATINGS = [
  { value: '', label: 'No rating' },
  { value: '5', label: '5 stars' },
  { value: '4', label: '4 stars' },
  { value: '3', label: '3 stars' },
  { value: '2', label: '2 stars' },
  { value: '1', label: '1 star' },
] as const;

/**
 * Create or edit one testimonial.
 *
 * Inline rather than in a dialog, for the reason `SuspendControl` gives: a modal
 * is focus management to get wrong, and revealing the form in place keeps the tab
 * order the same as the reading order.
 *
 * The `maxLength` values match `testimonialSchema`, which in turn matches the
 * CHECK constraints in migration 0005 — so a quote that is too long is stopped by
 * the field, then by Zod, then by the database, and the user never meets a
 * constraint violation with no field to attach it to.
 */
function TestimonialForm({
  testimonial,
  onDone,
  onCancel,
}: {
  testimonial?: TestimonialView;
  onDone: () => void;
  onCancel: () => void;
}) {
  // Guarded refresh: the card re-renders with the saved row once the refresh lands. See `shared/navigation/resilient-router.ts`.
  const { refresh } = useResilientRefresh(testimonial);
  const [quote, setQuote] = useState(testimonial?.quote ?? '');
  const [authorName, setAuthorName] = useState(testimonial?.authorName ?? '');
  const [authorRole, setAuthorRole] = useState(testimonial?.authorRole ?? '');
  const [authorCity, setAuthorCity] = useState(testimonial?.authorCity ?? '');
  const [rating, setRating] = useState(testimonial?.rating ? String(testimonial.rating) : '');
  const [isPublished, setIsPublished] = useState(testimonial?.isPublished ?? false);
  const [sortOrder, setSortOrder] = useState(String(testimonial?.sortOrder ?? 0));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const submit = () =>
    startTransition(async () => {
      setError(null);
      const result = await upsertTestimonial({
        id: testimonial?.id,
        quote,
        authorName,
        authorRole: authorRole || undefined,
        authorCity: authorCity || undefined,
        rating: rating ? Number(rating) : null,
        isPublished,
        sortOrder: Number(sortOrder) || 0,
      });

      if (!result.ok) {
        // The field errors from `createAction()`'s Zod stage are the useful ones —
        // "at least a sentence" beats "check your input".
        const fields = result.error.fields;
        const firstField = fields ? Object.values(fields)[0]?.[0] : undefined;
        setError(firstField ?? result.error.message);
        return;
      }

      toast.success(
        testimonial
          ? 'Testimonial saved.'
          : isPublished
            ? 'Testimonial published to the home page.'
            : 'Testimonial saved as a draft.',
      );
      onDone();
      refresh();
    });

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="t-quote">Quote</Label>
        <Textarea
          id="t-quote"
          value={quote}
          onChange={(e) => setQuote(e.target.value)}
          rows={4}
          maxLength={600}
          required
          placeholder="What the family actually said."
        />
        <p className="text-xs text-muted-foreground">
          {quote.length}/600. Print it as it was said — an edited quote is not a testimonial.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="t-name">Name</Label>
          <Input
            id="t-name"
            value={authorName}
            onChange={(e) => setAuthorName(e.target.value)}
            maxLength={120}
            required
            placeholder="Fatima S."
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="t-role">Role</Label>
          <Input
            id="t-role"
            value={authorRole}
            onChange={(e) => setAuthorRole(e.target.value)}
            maxLength={120}
            placeholder="Parent of two"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="t-city">City</Label>
          <Input
            id="t-city"
            value={authorCity}
            onChange={(e) => setAuthorCity(e.target.value)}
            maxLength={120}
            placeholder="Hyderabad"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="t-rating">Rating</Label>
          <Select id="t-rating" value={rating} onChange={(e) => setRating(e.target.value)}>
            {RATINGS.map((r) => (
              <option key={r.value || 'none'} value={r.value}>
                {r.label}
              </option>
            ))}
          </Select>
          <p className="text-xs text-muted-foreground">
            Leave empty unless they gave one. Five invented stars is a small lie on a trust page.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-6">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="t-order">Order</Label>
          <Input
            id="t-order"
            type="number"
            min={0}
            max={999}
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
            className="w-24"
          />
        </div>

        {/* A real checkbox with a real label, not a div styled as a switch: the
            native control is keyboard-operable and announces its state without
            any ARIA at all. */}
        <label className="flex items-center gap-2.5 pb-2.5 text-sm">
          <input
            type="checkbox"
            checked={isPublished}
            onChange={(e) => setIsPublished(e.target.checked)}
            className="size-4 accent-[var(--color-primary)]"
          />
          Show on the home page
        </label>
      </div>

      {error && (
        <p role="alert" className="text-sm text-[var(--danger-text)]">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
          {testimonial ? 'Save changes' : 'Add testimonial'}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** Reveals the create form. Collapsed by default so the list stays the subject. */
export function NewTestimonial() {
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <Button size="sm" onClick={() => setOpen(true)}>
        <Plus aria-hidden="true" />
        New testimonial
      </Button>
    );
  }

  return (
    <Card className="w-full">
      <CardContent className="p-5">
        <h2 className="mb-4 type-h3">New testimonial</h2>
        <TestimonialForm onDone={() => setOpen(false)} onCancel={() => setOpen(false)} />
      </CardContent>
    </Card>
  );
}

/**
 * One testimonial, with its controls.
 *
 * Publish and unpublish go through the same `upsertTestimonial` as the form — one
 * write path, so the cache invalidation (`updateTag('testimonials')`) cannot be
 * correct on one route and missing on another. Two moderation paths in this
 * codebase drifted exactly that way: hiding a review invalidated the public cache
 * when reached from a report and not when reached from the reviews list.
 */
export function TestimonialCard({ testimonial }: { testimonial: TestimonialView }) {
  // Guarded refresh: the card re-renders with the saved row once the refresh lands. See `shared/navigation/resilient-router.ts`.
  const { refresh } = useResilientRefresh(testimonial);
  const [editing, setEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [pending, startTransition] = useTransition();

  const togglePublished = () =>
    startTransition(async () => {
      const result = await upsertTestimonial({
        id: testimonial.id,
        quote: testimonial.quote,
        authorName: testimonial.authorName,
        authorRole: testimonial.authorRole ?? undefined,
        authorCity: testimonial.authorCity ?? undefined,
        rating: testimonial.rating,
        isPublished: !testimonial.isPublished,
        sortOrder: testimonial.sortOrder,
      });
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      toast.success(testimonial.isPublished ? 'Taken off the home page.' : 'Now on the home page.');
      refresh();
    });

  const remove = () =>
    startTransition(async () => {
      const result = await deleteTestimonial({ id: testimonial.id });
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      toast.success('Testimonial removed.');
      setConfirmingDelete(false);
      refresh();
    });

  if (editing) {
    return (
      <Card>
        <CardContent className="p-5">
          <h3 className="mb-4 type-h3">Edit testimonial</h3>
          <TestimonialForm
            testimonial={testimonial}
            onDone={() => setEditing(false)}
            onCancel={() => setEditing(false)}
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-3 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={testimonial.isPublished ? 'success' : 'neutral'}>
            {testimonial.isPublished ? 'on the home page' : 'draft'}
          </Badge>
          {testimonial.rating !== null && <StarRating value={testimonial.rating} />}
          <span className="text-xs text-muted-foreground">order {testimonial.sortOrder}</span>
        </div>

        <blockquote className="text-sm leading-relaxed text-subtle-foreground">
          &ldquo;{testimonial.quote}&rdquo;
        </blockquote>

        <p className="text-sm">
          <span className="font-medium">{testimonial.authorName}</span>
          {(testimonial.authorRole || testimonial.authorCity) && (
            <span className="text-muted-foreground">
              {' · '}
              {[testimonial.authorRole, testimonial.authorCity].filter(Boolean).join(', ')}
            </span>
          )}
        </p>

        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
          <Button variant="outline" size="sm" disabled={pending} onClick={togglePublished}>
            {pending ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : testimonial.isPublished ? (
              <EyeOff aria-hidden="true" />
            ) : (
              <Eye aria-hidden="true" />
            )}
            {testimonial.isPublished ? 'Unpublish' : 'Publish'}
          </Button>

          <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
            <Pencil aria-hidden="true" />
            Edit
          </Button>

          {confirmingDelete ? (
            <>
              <Button variant="destructive" size="sm" disabled={pending} onClick={remove}>
                {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
                Remove permanently
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirmingDelete(false)}>
                Keep it
              </Button>
            </>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => setConfirmingDelete(true)}>
              <Trash2 aria-hidden="true" />
              Remove
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
