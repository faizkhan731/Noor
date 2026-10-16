import { describe, expect, it } from 'vitest';

import { lockedContactCopy } from '@/features/booking/contact-copy';
import { BOOKING_STATUSES } from '@/features/booking/schemas';

/**
 * The contact panel's explanation when it has no details to show.
 *
 * A scholar reading an enquiry they had already *declined* was told "You will see
 * their phone and email as soon as you accept" — an action that no longer exists,
 * implying details that will never come. Every status, both sides, is walked here
 * so the copy cannot go stale for one state again.
 */

const copy = (
  status: (typeof BOOKING_STATUSES)[number],
  viewerIsScholar: boolean,
  unlocked = false,
) =>
  lockedContactCopy({
    status,
    viewerIsScholar,
    contactUnlocked: unlocked,
    counterpartyName: 'Bilal',
  });

describe('lockedContactCopy', () => {
  it('promises details on acceptance only while acceptance is still possible', () => {
    for (const status of BOOKING_STATUSES) {
      for (const scholar of [true, false]) {
        const { body } = copy(status, scholar);
        const promises = /as soon as you accept|until Bilal accepts/.test(body);
        expect(promises, `${status} / ${scholar ? 'scholar' : 'seeker'}`).toBe(
          status === 'pending',
        );
      }
    }
  });

  it('says why nothing was shared on a closed enquiry, from each side', () => {
    expect(copy('declined', true).body).toMatch(/^You declined this enquiry/);
    expect(copy('declined', false).body).toMatch(/^Bilal declined this enquiry/);
    expect(copy('expired', true).body).toMatch(/expired without a reply/);
    expect(copy('expired', false).body).toMatch(/expired before Bilal replied/);
    expect(copy('cancelled', false).body).toMatch(/cancelled before it was accepted/);
    for (const s of ['declined', 'expired', 'cancelled'] as const) {
      expect(copy(s, true).title).toBe('Contact details were not shared');
    }
  });

  it('keeps the pending wording on both sides', () => {
    expect(copy('pending', true)).toEqual({
      title: 'Contact details are hidden',
      body: 'You will see their phone and email as soon as you accept. Yours stays private until then too.',
    });
    expect(copy('pending', false).body).toContain('until Bilal accepts');
  });

  it('never calls released details "hidden" once the enquiry was accepted', () => {
    for (const status of ['accepted', 'confirmed', 'completed', 'cancelled', 'no_show'] as const) {
      const c = copy(status, true, true);
      expect(c.title, status).toBe('Contact details unavailable');
      expect(c.body, status).not.toMatch(/accept\b(?!ed)/);
    }
  });

  it('has a non-empty explanation for every state', () => {
    for (const status of BOOKING_STATUSES) {
      for (const scholar of [true, false]) {
        const c = copy(status, scholar);
        expect(c.title.length).toBeGreaterThan(0);
        expect(c.body.length).toBeGreaterThan(20);
      }
    }
  });
});
