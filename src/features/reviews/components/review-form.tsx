'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Loader2, Star } from 'lucide-react';

import { cn } from '@/lib/utils/cn';
import { useResilientRouter } from '@/shared/navigation/resilient-router';
import { Button } from '@/shared/ui/button';
import { Input, Label, Textarea } from '@/shared/ui/field';
import { submitReview } from '../actions';

const DIMENSIONS = [
  { key: 'knowledge', label: 'Knowledge', hint: 'Depth and accuracy of what they taught' },
  { key: 'punctuality', label: 'Punctuality', hint: 'Turned up when they said they would' },
  { key: 'communication', label: 'Communication', hint: 'Clear, responsive, easy to reach' },
  { key: 'conduct', label: 'Conduct', hint: 'Manner and adab throughout' },
] as const;

type DimensionKey = (typeof DIMENSIONS)[number]['key'];

function Stars({
  value,
  onChange,
  label,
  size = 'md',
}: {
  value: number;
  onChange: (n: number) => void;
  label: string;
  size?: 'md' | 'lg';
}) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;

  return (
    // A radiogroup, not five buttons: arrow keys work, and a screen reader
    // announces "3 of 5" rather than five unrelated toggles.
    <div
      role="radiogroup"
      aria-label={label}
      className="flex items-center gap-1"
      onMouseLeave={() => setHover(0)}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} out of 5`}
          onClick={() => onChange(n)}
          onMouseEnter={() => setHover(n)}
          className="rounded p-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
        >
          <Star
            className={cn(
              size === 'lg' ? 'size-8' : 'size-5',
              'transition-colors',
              n <= shown
                ? 'fill-[var(--color-gold-500)] text-[var(--color-gold-600)]'
                : 'text-border-strong',
            )}
            aria-hidden="true"
          />
        </button>
      ))}
    </div>
  );
}

/**
 * Review composer.
 *
 * Only the overall rating is required. Asking for five scores plus prose is how
 * you get no reviews at all — and one honest star rating is worth more to the
 * next family than four blank dimensions.
 */
export function ReviewForm({
  bookingId,
  scholarName,
  serviceName,
}: {
  bookingId: string;
  scholarName: string;
  serviceName: string;
}) {
  const router = useRouter();
  // Push and replace go through the guarded navigator: a programmatic
  // navigation on Next 16.2.12 sometimes never commits, which would leave the
  // reader on the form they just submitted with no sign anything happened.
  // See `shared/navigation/resilient-router.ts`.
  const nav = useResilientRouter();
  const [rating, setRating] = useState(0);
  const [dimensions, setDimensions] = useState<Record<DimensionKey, number>>({
    knowledge: 0,
    punctuality: 0,
    communication: 0,
    conduct: 0,
  });
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (rating === 0) {
          setError('Please give an overall rating.');
          return;
        }
        startTransition(async () => {
          setError(null);
          const result = await submitReview({
            bookingId,
            rating,
            knowledge: dimensions.knowledge || null,
            punctuality: dimensions.punctuality || null,
            communication: dimensions.communication || null,
            conduct: dimensions.conduct || null,
            title: title || undefined,
            body: body || undefined,
          });
          if (!result.ok) {
            setError(result.error.message);
            return;
          }
          nav.push('/dashboard/requests');
          router.refresh();
        });
      }}
    >
      <div className="flex flex-col items-center gap-3 text-center">
        <p className="text-base text-muted-foreground">
          How was {serviceName} with {scholarName}?
        </p>
        <Stars value={rating} onChange={setRating} label="Overall rating" size="lg" />
      </div>

      <div className="flex flex-col gap-4 rounded-lg border border-border p-5">
        <p className="text-base text-muted-foreground">
          Optional detail. Skip anything you did not notice.
        </p>
        {DIMENSIONS.map((d) => (
          <div key={d.key} className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-base font-medium">{d.label}</p>
              <p className="text-base text-muted-foreground">{d.hint}</p>
            </div>
            <Stars
              value={dimensions[d.key]}
              onChange={(n) => setDimensions((p) => ({ ...p, [d.key]: n }))}
              label={d.label}
            />
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-2">
        <Label className="text-lg" htmlFor="title">
          Headline
        </Label>
        <Input
          className="h-14"
          id="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={120}
          placeholder="Patient and extremely well prepared"
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label className="text-lg" htmlFor="body">
          Your review
        </Label>
        <Textarea
          id="body"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={6}
          maxLength={2000}
          placeholder="What went well, and what the next family should know."
        />
        <p className="text-base text-muted-foreground">
          This is public and permanent, and {scholarName} may add one reply. Please write what you
          would be willing to say to them directly.
        </p>
      </div>

      {error && (
        <p role="alert" className="text-base text-[var(--danger-text)]">
          {error}
        </p>
      )}

      <Button type="submit" size="lg" disabled={pending}>
        {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
        Publish review
      </Button>
    </form>
  );
}
