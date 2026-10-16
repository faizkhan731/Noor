'use client';

import { useState, useTransition } from 'react';
import { AlertTriangle, Eye, EyeOff, Loader2, MapPin, MapPinOff, Pencil, Plus } from 'lucide-react';
import { toast } from 'sonner';

import { useResilientRefresh } from '@/shared/navigation/resilient-router';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import { FieldError, Input, Label, Select } from '@/shared/ui/field';

import { setCityActive, upsertCity } from '../actions';

/**
 * The view-model this editor takes.
 *
 * Declared here rather than imported from `features/admin/queries`, where the read
 * lives: a feature may not import from a sibling feature, and structural typing
 * means the row that query returns satisfies this without either slice knowing about
 * the other. `app/(admin)` owns the wiring, being the layer allowed to see both.
 * Same arrangement as `TestimonialView`.
 */
export type CityView = {
  id: number;
  name: string;
  slug: string;
  stateId: number;
  stateName: string;
  stateSlug: string;
  countrySlug: string;
  population: number | null;
  scholarCount: number;
  isActive: boolean;
  lat: number | null;
  lng: number | null;
  path: string | null;
};

/** Fields that render their own error message beneath the input. */
const INLINE_ERROR_FIELDS = new Set(['stateId', 'slug', 'lat']);

export type StateOption = { id: number; name: string; slug: string };

/**
 * Name → slug, offered as a suggestion and never imposed.
 *
 * It runs only while the slug field is untouched on a *new* city. Editing an
 * existing city must never rewrite its slug from its name: the slug is the public
 * address, it is in the sitemap and it is the cache tag, so a rename that silently
 * moved the URL would retire a page that was ranking.
 */
function suggestSlug(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

const numberOrNull = (value: string): number | null => {
  const trimmed = value.trim();
  if (trimmed === '') return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
};

function CityForm({
  city,
  states,
  onDone,
  onCancel,
}: {
  city?: CityView;
  states: readonly StateOption[];
  onDone: () => void;
  onCancel: () => void;
}) {
  // Guarded refresh: the row re-renders with the saved city once the refresh lands.
  // See `shared/navigation/resilient-router.ts` and ADR-005.
  const { refresh } = useResilientRefresh(city);
  const [stateId, setStateId] = useState(String(city?.stateId ?? states[0]?.id ?? ''));
  const [name, setName] = useState(city?.name ?? '');
  const [slug, setSlug] = useState(city?.slug ?? '');
  const [slugTouched, setSlugTouched] = useState(Boolean(city));
  const [population, setPopulation] = useState(
    city?.population === null || city?.population === undefined ? '' : String(city.population),
  );
  const [lat, setLat] = useState(
    city?.lat === null || city?.lat === undefined ? '' : String(city.lat),
  );
  const [lng, setLng] = useState(
    city?.lng === null || city?.lng === undefined ? '' : String(city.lng),
  );
  const [isActive, setIsActive] = useState(city?.isActive ?? true);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();

  const effectiveSlug = slugTouched ? slug : suggestSlug(name);

  const submit = () =>
    startTransition(async () => {
      setError(null);
      setFieldErrors({});

      const result = await upsertCity({
        id: city?.id,
        stateId: Number(stateId),
        name,
        slug: effectiveSlug,
        population: numberOrNull(population),
        lat: numberOrNull(lat),
        lng: numberOrNull(lng),
        isActive,
      });

      if (!result.ok) {
        const fields = result.error.fields;
        if (fields) {
          setFieldErrors(
            Object.fromEntries(
              Object.entries(fields).map(([key, messages]) => [key, messages[0] ?? '']),
            ),
          );
        }
        // A message that already sits under its field is not repeated above the
        // button — it showed twice for every slug error. The summary carries only
        // what no rendered field owns (name, population, longitude), and the
        // generic message when the database refused for a reason no field owns.
        const unowned = fields
          ? Object.entries(fields).find(([key]) => !INLINE_ERROR_FIELDS.has(key))?.[1]?.[0]
          : undefined;
        setError(unowned ?? (fields ? null : result.error.message));
        return;
      }

      toast.success(
        city
          ? 'City saved.'
          : isActive
            ? // Not "it is in the sitemap": `sitemap.ts` lists only cities that have
              // a listed scholar, on purpose, so saying so would be untrue for
              // every city on the day it is created.
              `${name} is live — the page exists now, and it joins the sitemap once a teacher is listed there.`
            : `${name} saved. It has no public page until you put it on the site.`,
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
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="c-name">City name</Label>
          <Input
            id="c-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            required
            placeholder="Bareilly"
            aria-describedby="c-name-hint"
          />
          <p id="c-name-hint" className="text-xs text-muted-foreground">
            Rendered as the page heading and in every title on that page.
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="c-state">State</Label>
          <Select
            id="c-state"
            value={stateId}
            onChange={(e) => setStateId(e.target.value)}
            required
            aria-invalid={fieldErrors.stateId ? true : undefined}
            aria-describedby={fieldErrors.stateId ? 'c-state-error' : undefined}
          >
            {states.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
          {/* FieldError is role="alert": with the message no longer repeated in the
              form summary, this is what announces it to a screen reader. */}
          {fieldErrors.stateId && (
            <FieldError id="c-state-error" className="text-xs">
              {fieldErrors.stateId}
            </FieldError>
          )}
        </div>

        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label htmlFor="c-slug">Address</Label>
          <Input
            id="c-slug"
            value={effectiveSlug}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(e.target.value);
            }}
            maxLength={64}
            required
            spellCheck={false}
            placeholder="bareilly"
            aria-describedby={fieldErrors.slug ? 'c-slug-hint c-slug-error' : 'c-slug-hint'}
            aria-invalid={fieldErrors.slug ? true : undefined}
          />
          <p id="c-slug-hint" className="font-mono text-xs break-all text-muted-foreground">
            /{states.find((s) => String(s.id) === stateId)?.slug ?? 'state'}/{effectiveSlug || '…'}
            {city && city.slug !== effectiveSlug && (
              /* Emphasis rather than a colour: there is no `--warning-text` token,
                 and inventing one for a single sentence would put a colour outside
                 the ramp the contrast gate measures. */
              <span className="ms-2 font-sans font-medium text-foreground">
                <AlertTriangle className="me-1 inline size-3.5 align-[-2px]" aria-hidden="true" />
                Changing this retires the old page. Anything linking to /{city.slug} stops working.
              </span>
            )}
          </p>
          {fieldErrors.slug && (
            <FieldError id="c-slug-error" className="text-xs">
              {fieldErrors.slug}
            </FieldError>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="c-population">Population</Label>
          <Input
            id="c-population"
            type="number"
            min={0}
            value={population}
            onChange={(e) => setPopulation(e.target.value)}
            placeholder="Leave empty if unknown"
          />
        </div>

        <div className="flex items-end gap-3">
          <div className="flex flex-1 flex-col gap-1.5">
            <Label htmlFor="c-lat">Latitude</Label>
            <Input
              id="c-lat"
              value={lat}
              onChange={(e) => setLat(e.target.value)}
              inputMode="decimal"
              placeholder="28.367"
              aria-invalid={fieldErrors.lat ? true : undefined}
              aria-describedby={fieldErrors.lat ? 'c-lat-error' : undefined}
            />
          </div>
          <div className="flex flex-1 flex-col gap-1.5">
            <Label htmlFor="c-lng">Longitude</Label>
            <Input
              id="c-lng"
              value={lng}
              onChange={(e) => setLng(e.target.value)}
              inputMode="decimal"
              placeholder="79.4304"
            />
          </div>
        </div>

        <p className="text-xs text-muted-foreground sm:col-span-2">
          Both coordinates or neither. Prayer times are computed from them, so a city with only one
          of the two would be placed at sea — and a city with none simply stays out of the prayer
          picker.
        </p>
        {fieldErrors.lat && (
          <FieldError id="c-lat-error" className="text-xs sm:col-span-2">
            {fieldErrors.lat}
          </FieldError>
        )}
      </div>

      {/* A real checkbox with a real label: keyboard-operable and it announces its
          own state without any ARIA. */}
      <label className="flex items-center gap-2.5 text-sm">
        <input
          type="checkbox"
          checked={isActive}
          onChange={(e) => setIsActive(e.target.checked)}
          className="size-4 accent-[var(--color-primary)]"
        />
        Live on the site — a public page and a place in the city list
      </label>

      {error && (
        <p role="alert" className="text-sm text-[var(--danger-text)]">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
          {city ? 'Save changes' : 'Add city'}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** Reveals the create form. Collapsed by default so the list stays the subject. */
export function NewCity({ states }: { states: readonly StateOption[] }) {
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <Button size="sm" onClick={() => setOpen(true)}>
        <Plus aria-hidden="true" />
        New city
      </Button>
    );
  }

  return (
    <Card className="w-full">
      <CardContent className="p-5">
        <h2 className="mb-4 type-h3">New city</h2>
        <CityForm states={states} onDone={() => setOpen(false)} onCancel={() => setOpen(false)} />
      </CardContent>
    </Card>
  );
}

/**
 * One city in the list, with its controls.
 *
 * The two things an administrator comes here to do are visible without opening
 * anything: whether the city is live, and whether it has coordinates — the second
 * because a city with none is silently absent from the prayer picker (0019), which
 * is the kind of gap nobody reports.
 */
export function CityRow({ city, states }: { city: CityView; states: readonly StateOption[] }) {
  // Guarded refresh — see ADR-005.
  const { refresh } = useResilientRefresh(city);
  const [editing, setEditing] = useState(false);
  const [pending, startTransition] = useTransition();

  const toggleActive = () =>
    startTransition(async () => {
      const result = await setCityActive({ id: city.id, isActive: !city.isActive });
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      toast.success(
        city.isActive
          ? `${city.name} is off the site. Its page and sitemap entry are gone; nothing else changed.`
          : `${city.name} is live again.`,
      );
      refresh();
    });

  if (editing) {
    return (
      <Card>
        <CardContent className="p-5">
          {/* `h2`, not `h3`: the page's only `h1` is the DashboardHeader title, so an
              `h3` here skips a level — which axe reports as `heading-order` and a
              screen-reader user experiences as a missing section. `type-h3` is a type
              scale, not a document level; the two are deliberately separable. */}
          <h2 className="mb-4 type-h3">Edit {city.name}</h2>
          <CityForm
            city={city}
            states={states}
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
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          {/* See the note on the edit heading: h1 → h3 is a skipped level. */}
          <h2 className="text-base font-medium">{city.name}</h2>
          <span className="text-sm text-muted-foreground">{city.stateName}</span>
          <span className="font-mono text-xs text-muted-foreground">/{city.slug}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={city.isActive ? 'success' : 'neutral'}>
            {city.isActive ? 'live' : 'off the site'}
          </Badge>
          <Badge variant={city.scholarCount > 0 ? 'primary' : 'outline'}>
            {city.scholarCount} {city.scholarCount === 1 ? 'scholar' : 'scholars'}
          </Badge>
          {city.lat !== null && city.lng !== null ? (
            <Badge variant="outline">
              <MapPin className="me-1 size-3" aria-hidden="true" />
              {city.lat.toFixed(3)}, {city.lng.toFixed(3)}
            </Badge>
          ) : (
            /* Not a colour-only signal: the icon is decorative and the words carry
               the meaning, so this reads the same to a screen reader. */
            <Badge variant="warning">
              <MapPinOff className="me-1 size-3" aria-hidden="true" />
              no coordinates — not in the prayer picker
            </Badge>
          )}
          {city.population !== null && (
            <span className="text-xs text-muted-foreground">
              population {city.population.toLocaleString('en-IN')}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
          <Button variant="outline" size="sm" disabled={pending} onClick={toggleActive}>
            {pending ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : city.isActive ? (
              <EyeOff aria-hidden="true" />
            ) : (
              <Eye aria-hidden="true" />
            )}
            {city.isActive ? 'Take off the site' : 'Put on the site'}
          </Button>

          <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
            <Pencil aria-hidden="true" />
            Edit
          </Button>

          {/* A plain anchor, not a `<Link>`: this leaves the admin console for the
              public site, and a `target="_blank"` document load is the honest way to
              check a page an edit just changed. */}
          {city.path && (
            <a
              href={city.path}
              target="_blank"
              rel="noreferrer"
              className="ms-auto text-sm text-primary underline underline-offset-4"
            >
              View the public page
              <span className="sr-only"> for {city.name} (opens in a new tab)</span>
            </a>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
