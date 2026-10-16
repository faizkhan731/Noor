import { describe, expect, it } from 'vitest';

import { buildVerificationPanel } from '@/features/verification/panel';

/** A scholar with nothing submitted and nothing uploaded. */
function state(overrides: Partial<Parameters<typeof buildVerificationPanel>[0]> = {}) {
  return {
    requestId: null,
    status: null,
    submittedAt: null,
    reason: null,
    reasonCode: null,
    level: 'unverified',
    documentCount: 0,
    ...overrides,
  };
}

describe('buildVerificationPanel', () => {
  it('offers nothing to submit until a document exists', () => {
    const view = buildVerificationPanel(state());
    expect(view.canSubmit).toBe(false);
    expect(view.canWithdraw).toBe(false);
    expect(view.headline).toBe('Not submitted yet');
  });

  it('offers submission once a document is on file', () => {
    const view = buildVerificationPanel(state({ documentCount: 2 }));
    expect(view.canSubmit).toBe(true);
    expect(view.detail).toContain('2 documents on file');
  });

  it('pluralises a single document', () => {
    expect(buildVerificationPanel(state({ documentCount: 1 })).detail).toContain('1 document on');
  });

  describe('while a request is open', () => {
    // The EXCLUDE constraint `one_open_request_per_scholar` covers exactly
    // `pending` and `info_requested`, so a second submission in either state is
    // refused by the database. Offering the button would produce an error the
    // scholar cannot act on.
    it.each(['pending', 'info_requested'])('refuses a second submission in %s', (status) => {
      const view = buildVerificationPanel(
        state({ status, requestId: 'r1', documentCount: 3, submittedAt: '2026-07-01T00:00:00Z' }),
      );
      expect(view.canSubmit).toBe(false);
      expect(view.canWithdraw).toBe(true);
    });

    it('cannot offer withdrawal without a request to target', () => {
      // Defensive: withdraw needs an id, and a status with no row is incoherent.
      expect(buildVerificationPanel(state({ status: 'pending' })).canWithdraw).toBe(false);
    });

    it('names the date it was submitted', () => {
      const view = buildVerificationPanel(
        state({ status: 'pending', requestId: 'r1', submittedAt: '2026-07-01T09:00:00Z' }),
      );
      expect(view.detail).toContain('1 Jul');
    });
  });

  describe('after a decision', () => {
    it('shows the free-text reason when staff wrote one', () => {
      const view = buildVerificationPanel(
        state({ status: 'rejected', reason: 'The seal is cropped.', documentCount: 1 }),
      );
      expect(view.detail).toContain('The seal is cropped.');
      expect(view.tone).toBe('danger');
      expect(view.canSubmit).toBe(true);
    });

    it('falls back to the reason code when nobody typed an explanation', () => {
      // `verification.decide` refuses a rejection without a code, so the code is
      // the one thing guaranteed to be there.
      const view = buildVerificationPanel(
        state({ status: 'rejected', reasonCode: 'expired', documentCount: 1 }),
      );
      expect(view.detail).toContain('Document has expired');
    });

    it('treats an approval at the requested level as finished', () => {
      const view = buildVerificationPanel(
        state({ status: 'approved', level: 'document_verified', documentCount: 2 }),
      );
      expect(view.tone).toBe('success');
      expect(view.headline).toBe('Sanad Verified');
      expect(view.canSubmit).toBe(false);
      expect(view.canWithdraw).toBe(false);
    });

    it('still offers a way forward if an approval left the level below the target', () => {
      const view = buildVerificationPanel(
        state({ status: 'approved', level: 'id_verified', documentCount: 2 }),
      );
      expect(view.canSubmit).toBe(true);
    });

    it('lets a withdrawn request be submitted again', () => {
      const view = buildVerificationPanel(
        state({ status: 'withdrawn', requestId: 'r1', documentCount: 1 }),
      );
      expect(view.canSubmit).toBe(true);
      expect(view.canWithdraw).toBe(false);
    });
  });

  it('degrades to unverified on a level it does not recognise', () => {
    // The column is an enum, so this is unreachable through the app — but a
    // lookup miss here would throw on `VERIFICATION_LEVELS[level].rank` and take
    // the whole dashboard down with it.
    const view = buildVerificationPanel(state({ status: 'approved', level: 'sideways' }));
    expect(view.headline).toBe('Not verified');
  });
});
