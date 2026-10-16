import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  alternativesIntro,
  browseHref,
  declineNotificationCopy,
  fitsBudget,
  joinNames,
  parseDeclineReason,
  rankAlternatives,
  searchPlan,
  seekerNudgeCopy,
  showsAlternatives,
  type AlternativeScholar,
  type Candidate,
} from '@/features/booking/alternatives-rank';

/**
 * "Three other scholars who could help" (docs/03 UF-1, UF-3).
 *
 * The suggestions reach a seeker on the enquiry page, in the decline
 * notification and in the 72-hour message, so their ordering rules are pinned
 * here once: verified first, the city before online (online first after an
 * out-of-area decline), within-budget first after a rate decline, search order
 * otherwise — and never maslak or madhhab (PRD TS-4).
 */

function scholar(id: string, over: Partial<AlternativeScholar> = {}): AlternativeScholar {
  return {
    id,
    slug: `s-${id}`,
    fullName: `Scholar ${id}`,
    avatarUrl: null,
    headline: null,
    cityName: 'Lucknow',
    verificationLevel: 'document_verified',
    verifiedAt: null,
    ratingAvg: 0,
    ratingCount: 0,
    teachesOnline: true,
    teachesOffline: true,
    salaryMinMinor: null,
    salaryPeriod: 'month',
    ...over,
  };
}

const c = (s: AlternativeScholar, source: Candidate['source'] = 'online'): Candidate => ({
  scholar: s,
  source,
});

const base = {
  reason: null,
  budgetMaxMinor: null,
  budgetPeriod: 'month',
  excludeIds: new Set<string>(),
} as const;

const ids = (xs: AlternativeScholar[]) => xs.map((x) => x.id);

describe('parseDeclineReason', () => {
  it('reads the code and the note the decline action writes', () => {
    expect(parseDeclineReason('out_of_area: I only cover Lucknow')).toEqual({
      code: 'out_of_area',
      label: 'Outside the area I cover',
      note: 'I only cover Lucknow',
    });
  });

  it('reads a bare code', () => {
    expect(parseDeclineReason('rate')).toMatchObject({ code: 'rate', note: null });
  });

  it('keeps a legacy free-text reason as a note with no code', () => {
    expect(parseDeclineReason('Busy this month')).toEqual({
      code: null,
      label: null,
      note: 'Busy this month',
    });
  });

  it('is empty for no reason', () => {
    expect(parseDeclineReason(null)).toEqual({ code: null, label: null, note: null });
  });
});

describe('rankAlternatives', () => {
  it('returns at most three', () => {
    const list = ['a', 'b', 'c', 'd', 'e'].map((id) => c(scholar(id)));
    expect(rankAlternatives(list, base)).toHaveLength(3);
  });

  it('never suggests an excluded scholar — the one who declined, the seeker, anyone already asked', () => {
    const list = ['a', 'b', 'c', 'd'].map((id) => c(scholar(id)));
    expect(ids(rankAlternatives(list, { ...base, excludeIds: new Set(['a', 'c']) }))).toEqual([
      'b',
      'd',
    ]);
  });

  it('puts verified scholars first, keeping search order within each group', () => {
    const list = [
      c(scholar('u1', { verificationLevel: 'email_verified' })),
      c(scholar('v1')),
      c(scholar('u2', { verificationLevel: 'unverified' })),
      c(scholar('v2', { verificationLevel: 'institution_endorsed' })),
    ];
    expect(ids(rankAlternatives(list, { ...base, limit: 4 }))).toEqual(['v1', 'v2', 'u1', 'u2']);
  });

  it('puts the enquiry’s city before online by default', () => {
    const list = [c(scholar('online'), 'online'), c(scholar('local'), 'city')];
    expect(ids(rankAlternatives(list, base))).toEqual(['local', 'online']);
  });

  it('puts online first after an out-of-area decline', () => {
    const list = [c(scholar('local'), 'city'), c(scholar('online'), 'online')];
    expect(ids(rankAlternatives(list, { ...base, reason: 'out_of_area' }))).toEqual([
      'online',
      'local',
    ]);
  });

  it('lists a scholar found by both searches once', () => {
    const both = scholar('both');
    const list = [c(both, 'online'), c(scholar('x'), 'online'), c(both, 'city')];
    const result = rankAlternatives(list, base);
    expect(ids(result)).toEqual(['both', 'x']);
  });

  it('puts within-budget scholars first after a rate decline, without dropping the rest', () => {
    const list = [
      c(scholar('dear', { salaryMinMinor: 3_000_000 })),
      c(scholar('fits', { salaryMinMinor: 1_000_000, verificationLevel: 'email_verified' })),
      c(scholar('unknown', { salaryMinMinor: null })),
    ];
    const opts = { ...base, reason: 'rate' as const, budgetMaxMinor: 1_500_000 };
    expect(ids(rankAlternatives(list, opts))).toEqual(['unknown', 'fits', 'dear']);
  });

  it('ignores the budget unless the decline was about the rate', () => {
    const list = [
      c(scholar('dear', { salaryMinMinor: 3_000_000 })),
      c(scholar('fits', { salaryMinMinor: 1_000_000, verificationLevel: 'email_verified' })),
    ];
    const opts = { ...base, reason: 'unavailable' as const, budgetMaxMinor: 1_500_000 };
    expect(ids(rankAlternatives(list, opts))).toEqual(['dear', 'fits']);
  });
});

describe('fitsBudget', () => {
  it('treats an unknown rate or an unknown budget as a fit, like search does', () => {
    expect(fitsBudget({ salaryMinMinor: null, salaryPeriod: 'month' }, 100, 'month')).toBe(true);
    expect(fitsBudget({ salaryMinMinor: 999, salaryPeriod: 'month' }, null, 'month')).toBe(true);
  });

  it('does not compare rates in different periods', () => {
    expect(fitsBudget({ salaryMinMinor: 10, salaryPeriod: 'hour' }, 100, 'month')).toBe(false);
  });
});

describe('PRD TS-4: maslak and madhhab are never inputs', () => {
  it('appear nowhere in the code that chooses alternatives', () => {
    for (const file of ['alternatives-rank.ts', 'alternatives.ts']) {
      const source = readFileSync(join(process.cwd(), 'src/features/booking', file), 'utf8')
        // Comments may explain the rule; code may not use the columns.
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');
      expect(source, file).not.toMatch(/maslak|madhhab/i);
    }
  });
});

describe('searchPlan', () => {
  it('searches online only for an online enquiry', () => {
    expect(searchPlan('online', 7)).toEqual(['online']);
  });
  it('searches the city, then online, for an in-person enquiry', () => {
    expect(searchPlan('offline', 7)).toEqual(['city', 'online']);
  });
  it('falls back to online when there is no city to search', () => {
    expect(searchPlan('offline', null)).toEqual(['online']);
  });
});

describe('browseHref', () => {
  it('pre-filters search to the same service and mode', () => {
    expect(browseHref({ serviceSlug: 'tarawih', mode: 'online', citySlug: 'lucknow' })).toBe(
      '/scholars?service=tarawih&mode=online',
    );
    expect(browseHref({ serviceSlug: 'tarawih', mode: 'offline', citySlug: 'lucknow' })).toBe(
      '/scholars?service=tarawih&city=lucknow',
    );
    expect(browseHref({ serviceSlug: null, mode: 'offline', citySlug: null })).toBe('/scholars');
  });
});

describe('showsAlternatives', () => {
  const now = Date.parse('2026-10-16T12:00:00Z');
  const hoursAgo = (h: number) => new Date(now - h * 3_600_000).toISOString();

  it('shows them for a declined or expired enquiry', () => {
    expect(showsAlternatives('declined', hoursAgo(1), now)).toBe(true);
    expect(showsAlternatives('expired', hoursAgo(400), now)).toBe(true);
  });

  it('shows them for a pending enquiry only from 72 hours — where the message links', () => {
    expect(showsAlternatives('pending', hoursAgo(71), now)).toBe(false);
    expect(showsAlternatives('pending', hoursAgo(72), now)).toBe(true);
  });

  it('never for a live or finished engagement', () => {
    for (const s of [
      'accepted',
      'confirmed',
      'in_progress',
      'completed',
      'cancelled',
      'no_show',
    ] as const) {
      expect(showsAlternatives(s, hoursAgo(500), now), s).toBe(false);
    }
  });
});

describe('copy', () => {
  it('joins names the way a sentence does', () => {
    expect(joinNames(['A'])).toBe('A');
    expect(joinNames(['A', 'B'])).toBe('A and B');
    expect(joinNames(['A', 'B', 'C'])).toBe('A, B and C');
  });

  it('the decline notification promises only what exists', () => {
    expect(declineNotificationCopy('Tarawih', 3)).toContain('3 other scholars');
    expect(declineNotificationCopy('Tarawih', 1)).toContain('another scholar');
    expect(declineNotificationCopy('Tarawih', 0)).not.toMatch(/suggested/);
  });

  it('the 72h message names the scholars it suggests', () => {
    const copy = seekerNudgeCopy({
      scholarName: 'Hafiz Bilal Ahmed',
      serviceName: 'Tarawih',
      alternatives: [{ fullName: 'A' }, { fullName: 'B' }, { fullName: 'C' }],
    });
    expect(copy.title).toBe('Still waiting? 3 scholars who could help');
    expect(copy.body).toContain('Hafiz Bilal Ahmed has not replied');
    expect(copy.body).toContain('A, B and C');
  });

  it('the 72h message still helps when there is nobody to suggest', () => {
    const copy = seekerNudgeCopy({ scholarName: 'X', serviceName: 'Tarawih', alternatives: [] });
    expect(copy.title).toBe('Still waiting for a reply');
    expect(copy.body).not.toMatch(/:/);
  });

  it('the intro says how the decline reason shaped the list', () => {
    const intro = (reason: 'out_of_area' | 'rate' | null, mode = 'offline', count = 3) =>
      alternativesIntro({
        status: 'declined',
        reason,
        mode,
        counterpartyName: 'X',
        serviceName: 'Tarawih',
        count,
      });
    expect(intro('out_of_area')).toContain('teach online');
    // Every suggestion for an online enquiry is online; there is no order to explain.
    expect(intro('out_of_area', 'online')).not.toContain('teach online');
    expect(intro('rate')).toContain('fit your budget');
    expect(intro(null)).toBe('X could not take this on. These scholars also offer Tarawih.');
    expect(intro(null, 'offline', 1)).toBe(
      'X could not take this on. This scholar also offers Tarawih.',
    );
    // With nobody to show, it must not point at "these scholars".
    expect(intro('out_of_area', 'offline', 0)).toBe('X could not take this on.');
  });
});
