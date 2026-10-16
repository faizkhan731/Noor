import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  REPORT_SUBJECT_NOUNS,
  REPORT_SUBJECT_TYPES,
  reportButtonName,
} from '@/features/moderation/report-subjects';

/**
 * The report affordance (PRD TS-5) and the database's list of reportable
 * subjects must agree, and every report button must say what it reports.
 *
 * The booking page carries two report buttons — the enquiry's and one per
 * message — and both were named "Report", so a screen-reader user heard the same
 * name twice with nothing to tell them apart.
 */
describe('report subjects', () => {
  it('match the newest reports_subject_type_check in the migrations', () => {
    const dir = join(process.cwd(), 'supabase', 'migrations');
    const files = readdirSync(dir)
      .filter((f) => f.endsWith('.sql'))
      .sort();
    let latest: string | null = null;
    for (const f of files) {
      const sql = readFileSync(join(dir, f), 'utf8');
      // The original inline check (0005) and any later re-statement of it.
      const m =
        /reports_subject_type_check\s+check\s*\(\s*subject_type\s+in\s*\(([^)]*)\)/i.exec(sql) ??
        (f.startsWith('0005_')
          ? /subject_type\s+text\s+not\s+null\s+check\s*\(\s*subject_type\s+in\s*\(([^)]*)\)/i.exec(
              sql,
            )
          : null);
      if (m) latest = m[1]!;
    }
    expect(latest, 'no reports_subject_type_check found').not.toBeNull();
    const allowed = [...latest!.matchAll(/'([a-z_]+)'/g)].map((x) => x[1]).sort();
    expect([...REPORT_SUBJECT_TYPES].sort()).toEqual(allowed);
  });

  it('include requests (migration 0046)', () => {
    expect(REPORT_SUBJECT_TYPES).toContain('request');
  });

  it('give every subject a button name that says what it reports', () => {
    for (const type of REPORT_SUBJECT_TYPES) {
      expect(REPORT_SUBJECT_NOUNS[type]).toMatch(/^[a-z]+$/);
      expect(reportButtonName(type)).toBe(`Report this ${REPORT_SUBJECT_NOUNS[type]}`);
    }
    expect(reportButtonName('booking')).toBe('Report this enquiry');
    expect(reportButtonName('message')).toBe('Report this message');
    expect(reportButtonName('scholar')).toBe('Report this profile');
    expect(reportButtonName('review')).toBe('Report this review');
    expect(reportButtonName('request')).toBe('Report this request');
  });

  it('name the booking page’s two buttons differently', () => {
    expect(reportButtonName('booking')).not.toBe(reportButtonName('message'));
  });
});
