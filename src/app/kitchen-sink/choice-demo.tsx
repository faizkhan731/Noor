'use client';

import { useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/shared/ui/button';
import { CheckboxCard, ChipToggle, ChoiceGroup, RadioCard } from '@/shared/ui/choice-group';

/**
 * The interactive half of the kitchen sink.
 *
 * `ChoiceGroup` and friends are controlled inputs — they take `checked` and
 * `onChange` — so demonstrating them at all requires state, and state requires a
 * client component. Kept in its own file so the rest of the page stays a server
 * component and the sink does not drag a bundle onto a route that is mostly
 * static swatches.
 */
export function ChoiceDemo() {
  const [subjects, setSubjects] = useState<string[]>(['quran']);
  const [audience, setAudience] = useState('children');
  const [times, setTimes] = useState<string[]>(['evening']);

  const toggle = (list: string[], value: string) =>
    list.includes(value) ? list.filter((x) => x !== value) : [...list, value];

  return (
    <div className="flex flex-col gap-8">
      <ChoiceGroup legend="Can teach" hint="Multi-select, as cards." columns={3}>
        {[
          { v: 'quran', l: 'Qur’an' },
          { v: 'qaida', l: 'Noorani Qaida' },
          { v: 'tajweed', l: 'Tajwid' },
          { v: 'hifz', l: 'Hifz' },
          { v: 'arabic', l: 'Arabic' },
          { v: 'studies', l: 'Islamic studies' },
        ].map((s) => (
          <CheckboxCard
            key={s.v}
            name="ks-subjects"
            value={s.v}
            label={s.l}
            checked={subjects.includes(s.v)}
            onChange={() => setSubjects(toggle(subjects, s.v))}
          />
        ))}
      </ChoiceGroup>

      <ChoiceGroup legend="Who is it for?" columns={3}>
        {[
          { v: 'myself', l: 'Myself', h: 'I am the student' },
          { v: 'children', l: 'My children', h: 'Only Sanad-verified teachers can reply' },
          { v: 'masjid', l: 'A masjid', h: 'Imamat, Tarawih or khutbah' },
        ].map((a) => (
          <RadioCard
            key={a.v}
            name="ks-audience"
            value={a.v}
            label={a.l}
            hint={a.h}
            checked={audience === a.v}
            onChange={() => setAudience(a.v)}
          />
        ))}
      </ChoiceGroup>

      <fieldset className="flex flex-col gap-3">
        <legend className="text-sm font-medium">Chips — the compact variant</legend>
        <div className="flex flex-wrap gap-2">
          {['morning', 'afternoon', 'evening', 'night'].map((t) => (
            <ChipToggle
              key={t}
              name="ks-times"
              value={t}
              label={t[0]!.toUpperCase() + t.slice(1)}
              checked={times.includes(t)}
              onChange={() => setTimes(toggle(times, t))}
            />
          ))}
        </div>
      </fieldset>

      <div className="flex flex-col gap-3">
        <p className="text-sm font-medium">Toasts</p>
        <div className="flex flex-wrap gap-3">
          <Button
            variant="outline"
            onClick={() => toast.success('Your reply was sent.')}
            type="button"
          >
            Success
          </Button>
          <Button
            variant="outline"
            type="button"
            onClick={() =>
              toast.error('Could not send that reply.', {
                description: 'Check your connection and try again.',
              })
            }
          >
            Error
          </Button>
          <Button
            variant="outline"
            type="button"
            onClick={() =>
              toast('Sign in to save profiles', {
                description: 'Saved teachers appear in your dashboard.',
                action: { label: 'Sign in', onClick: () => undefined },
              })
            }
          >
            With an action
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          `richColors` is off deliberately: sonner ships its own red and green, neither of which the
          contrast gate can see. The variants above use the tested tokens.
        </p>
      </div>
    </div>
  );
}
