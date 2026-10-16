import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

/**
 * The audit stage of `createAction()`.
 *
 * A subject-less audit row cannot be partitioned: `read_audit_log()` hides rows
 * about safeguarding reports from moderators by joining the row's *subject*, and
 * `moderation.report` used to be written with none — so every moderator could
 * read who had just reported something, child-safety reports included (migration
 * 0043). These pin the writer half of that fix.
 */

const inserted: Record<string, unknown>[] = [];

vi.mock('server-only', () => ({}));
vi.mock('@/lib/rate-limit', () => ({
  BUCKETS: {},
  rateLimiter: { check: async () => ({ allowed: true, remaining: 1, resetAt: new Date() }) },
  hashIdentifier: (v: string) => v,
}));
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'x-forwarded-for': '203.0.113.9', 'user-agent': 'vitest' }),
}));
vi.mock('@/lib/auth/session', () => ({
  getSessionContext: async () => ({ user: { id: 'user-1' }, role: 'moderator', onboarded: true }),
}));
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: () => ({
      insert: async (row: Record<string, unknown>) => {
        inserted.push(row);
        return { error: null };
      },
    }),
  }),
}));

const { createAction } = await import('@/lib/actions/create-action');
const { fail } = await import('@/lib/actions/errors');

describe('createAction audit rows', () => {
  beforeEach(() => {
    inserted.length = 0;
  });

  it('names the subject from the handler result', async () => {
    const action = createAction(
      {
        name: 'test.report',
        schema: z.object({ reason: z.string() }),
        audit: {
          subject: (_input, data: { reportId: string }) => ({ type: 'report', id: data.reportId }),
        },
      },
      async () => ({ reportId: 'r-1' }),
    );

    await action({ reason: 'spam' });

    expect(inserted).toHaveLength(1);
    expect(inserted[0]).toMatchObject({
      actor_id: 'user-1',
      action: 'test.report',
      subject_type: 'report',
      subject_id: 'r-1',
    });
  });

  it('names the subject from the parsed input', async () => {
    const action = createAction(
      {
        name: 'test.contact',
        schema: z.object({ messageId: z.string().trim() }),
        audit: { subject: (input) => ({ type: 'contact_message', id: input.messageId }) },
      },
      async () => ({ ok: true }),
    );

    await action({ messageId: '  m-1  ' });

    expect(inserted[0]).toMatchObject({ subject_type: 'contact_message', subject_id: 'm-1' });
  });

  it('`audit: true` still writes a subject-less row', async () => {
    const action = createAction({ name: 'test.plain', audit: true }, async () => 1);
    await action(undefined as never);
    expect(inserted[0]).toMatchObject({ subject_type: null, subject_id: null });
  });

  it('`audit: false` writes nothing — for actions whose SQL function audits itself', async () => {
    const action = createAction({ name: 'test.definer', audit: false }, async () => 1);
    await action(undefined as never);
    expect(inserted).toHaveLength(0);
  });

  it('a failed action is not audited', async () => {
    const action = createAction(
      { name: 'test.fails', audit: { subject: () => ({ type: 'report', id: 'x' }) } },
      async () => fail('FORBIDDEN', 'no'),
    );
    await action(undefined as never);
    expect(inserted).toHaveLength(0);
  });
});
