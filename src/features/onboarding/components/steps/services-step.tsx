'use client';

import { Check, Info, ShieldAlert } from 'lucide-react';
import { useState } from 'react';

import { cn } from '@/lib/utils/cn';
import { FieldError, Input, Select } from '@/shared/ui/field';
import { saveServicesStep } from '../../actions';
import type { ScholarDraft } from '../../queries';
import { StepFrame } from '../step-frame';
import { useStepSave } from '../use-step-save';

type Row = ScholarDraft['services'][number];

const PERIODS = [
  { value: 'hour', label: 'per hour' },
  { value: 'session', label: 'per session' },
  { value: 'day', label: 'per day' },
  { value: 'month', label: 'per month' },
  { value: 'event', label: 'per event' },
] as const;

export function ServicesStep({
  draft,
  catalogue,
  isVerified,
}: {
  draft: ScholarDraft;
  catalogue: { id: number; slug: string; name: string; involvesMinors: boolean }[];
  isVerified: boolean;
}) {
  const [rows, setRows] = useState<Map<number, Row>>(
    new Map(draft.services.map((s) => [s.serviceId, s])),
  );

  const { state, error, fieldErrors, autosave, saveNow } = useStepSave(saveServicesStep);

  const payload = (next: Map<number, Row>) => ({ services: [...next.values()] });

  const commit = (next: Map<number, Row>) => {
    setRows(new Map(next));
    autosave(payload(next));
  };

  const toggle = (serviceId: number) => {
    const next = new Map(rows);
    if (next.has(serviceId)) {
      next.delete(serviceId);
    } else {
      next.set(serviceId, {
        serviceId,
        mode: 'both',
        rateMin: null,
        rateMax: null,
        ratePeriod: 'hour',
        // Defaults to the scholar's overall policy from the location step, so
        // this is one fewer decision per service.
        teachesGender: draft.teachesGender,
      });
    }
    commit(next);
  };

  const patch = (serviceId: number, p: Partial<Row>) => {
    const current = rows.get(serviceId);
    if (!current) return;
    const next = new Map(rows);
    next.set(serviceId, { ...current, ...p });
    commit(next);
  };

  return (
    <StepFrame
      step="services"
      state={state}
      error={error}
      onContinue={() => void saveNow(payload(rows), '/onboarding/scholar/location')}
    >
      {fieldErrors.services && (
        <FieldError id="services-error">{fieldErrors.services[0]}</FieldError>
      )}

      <div className="flex items-start gap-3 rounded-xl border border-primary/15 bg-tint p-4 text-sm leading-relaxed text-subtle-foreground">
        <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
        <p>
          Pick what you offer. Rates are optional — leave them blank to show{' '}
          <span className="font-medium text-foreground">“rate on request”</span>.
        </p>
      </div>

      <ul className="flex flex-col gap-3">
        {catalogue.map((service) => {
          const row = rows.get(service.id);
          const selected = Boolean(row);
          const gatedForMinors = service.involvesMinors && !isVerified;

          return (
            <li
              key={service.id}
              className={cn(
                'rounded-xl border transition-[border-color,box-shadow] duration-200',
                selected
                  ? 'border-primary bg-surface shadow-sm ring-1 ring-primary'
                  : 'border-border bg-surface hover:border-border-strong',
              )}
            >
              <label
                className={cn(
                  'flex cursor-pointer items-start gap-3 rounded-xl p-4',
                  'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--focus-ring)]',
                )}
              >
                <input
                  type="checkbox"
                  checked={selected}
                  onChange={() => toggle(service.id)}
                  className="sr-only"
                />
                <span
                  aria-hidden="true"
                  className={cn(
                    'mt-0.5 grid size-5 shrink-0 place-items-center rounded-[0.3rem] border transition-colors',
                    selected
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border-strong',
                  )}
                >
                  {selected && <Check className="size-3.5" strokeWidth={3} />}
                </span>
                <span className="flex flex-1 flex-col gap-1">
                  <span className="font-medium">{service.name}</span>
                  {/*
                    PRD TS-2. Said plainly at the point of choosing, rather than
                    hiding the option: the scholar can still select it, and it
                    simply will not surface in search until verification passes.
                  */}
                  {gatedForMinors && (
                    <span className="flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground">
                      <ShieldAlert
                        className="mt-0.5 size-3.5 shrink-0 text-[var(--color-warning)]"
                        aria-hidden="true"
                      />
                      Involves teaching children — it will appear in search once your documents are
                      verified.
                    </span>
                  )}
                </span>
              </label>

              {selected && row && (
                <div className="grid gap-3 rounded-b-xl border-t border-border bg-surface-sunken/60 p-4 sm:grid-cols-4">
                  <Select
                    aria-label={`${service.name}: format`}
                    value={row.mode}
                    onChange={(e) => patch(service.id, { mode: e.target.value as Row['mode'] })}
                    className="h-10 text-sm"
                  >
                    <option value="both">Online &amp; in person</option>
                    <option value="online">Online only</option>
                    <option value="offline">In person only</option>
                  </Select>

                  <Input
                    type="number"
                    min={0}
                    inputMode="decimal"
                    placeholder="From ₹"
                    aria-label={`${service.name}: minimum rate`}
                    value={row.rateMin ?? ''}
                    onChange={(e) =>
                      patch(service.id, {
                        rateMin: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    className="h-10 text-sm"
                  />
                  <Input
                    type="number"
                    min={0}
                    inputMode="decimal"
                    placeholder="To ₹"
                    aria-label={`${service.name}: maximum rate`}
                    value={row.rateMax ?? ''}
                    onChange={(e) =>
                      patch(service.id, {
                        rateMax: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    className="h-10 text-sm"
                  />
                  <Select
                    aria-label={`${service.name}: rate period`}
                    value={row.ratePeriod}
                    onChange={(e) =>
                      patch(service.id, { ratePeriod: e.target.value as Row['ratePeriod'] })
                    }
                    className="h-10 text-sm"
                  >
                    {PERIODS.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </Select>

                  <Select
                    aria-label={`${service.name}: who you teach`}
                    value={row.teachesGender}
                    onChange={(e) =>
                      patch(service.id, { teachesGender: e.target.value as Row['teachesGender'] })
                    }
                    className="h-10 text-sm sm:col-span-2"
                  >
                    <option value="both">Teach anyone</option>
                    <option value="female">Girls and women only</option>
                    <option value="male">Boys and men only</option>
                  </Select>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </StepFrame>
  );
}
