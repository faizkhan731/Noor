import { randomBytes } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { readGoogleConfig, GOOGLE_SCOPE } from '@/lib/google/config';
import { buildEventPayload, createMeetLink, EVENTS_URL } from '@/lib/google/meet';
import { buildAuthUrl, exchangeCode, refreshAccessToken, revokeToken } from '@/lib/google/oauth';
import { createMeetForTeacher } from '@/lib/google/lesson';

const key = randomBytes(32);
const cfg = {
  clientId: 'cid',
  clientSecret: 'csecret',
  encryptionKey: key,
  redirectUri: 'http://localhost:3001/api/google/callback',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const store = (token: string | null = 'refresh-1') => ({
  load: vi.fn(async () => token),
  markInvalid: vi.fn(async () => {}),
});

describe('google config', () => {
  const env = {
    GOOGLE_CLIENT_ID: 'a',
    GOOGLE_CLIENT_SECRET: 'b',
    GOOGLE_TOKEN_ENCRYPTION_KEY: key.toString('base64'),
  };
  it('is off unless all three are present and the key is 32 bytes', () => {
    expect(readGoogleConfig({}, 'http://x')).toBeNull();
    expect(readGoogleConfig({ ...env, GOOGLE_CLIENT_SECRET: '' }, 'http://x')).toBeNull();
    expect(
      readGoogleConfig({ ...env, GOOGLE_TOKEN_ENCRYPTION_KEY: 'c2hvcnQ=' }, 'http://x'),
    ).toBeNull();
    expect(readGoogleConfig(env, 'https://noor.example/')?.redirectUri).toBe(
      'https://noor.example/api/google/callback',
    );
  });
});

describe('authorization URL', () => {
  it('asks for calendar.events only, offline, with PKCE and state', () => {
    const u = new URL(buildAuthUrl(cfg, { state: 'st', verifier: 'v'.repeat(50) }));
    expect(u.searchParams.get('scope')).toBe(GOOGLE_SCOPE);
    expect(GOOGLE_SCOPE).toBe('https://www.googleapis.com/auth/calendar.events');
    expect(u.searchParams.get('access_type')).toBe('offline');
    expect(u.searchParams.get('prompt')).toBe('consent');
    expect(u.searchParams.get('code_challenge_method')).toBe('S256');
    expect(u.searchParams.get('state')).toBe('st');
    expect(u.searchParams.get('redirect_uri')).toBe(cfg.redirectUri);
    expect(u.searchParams.get('client_secret')).toBeNull();
  });
});

describe('code exchange', () => {
  it('returns the refresh token only when the scope was granted', async () => {
    const ok = vi.fn(async () => json({ refresh_token: 'r', scope: GOOGLE_SCOPE }));
    expect(await exchangeCode(cfg, { code: 'c', verifier: 'v' }, ok as never)).toMatchObject({
      ok: true,
      refreshToken: 'r',
    });
    const body = String(
      (ok.mock.calls[0] as unknown[])[1] &&
        ((ok.mock.calls[0] as unknown[])[1] as RequestInit).body,
    );
    expect(body).toContain('code_verifier=v');

    const noScope = vi.fn(async () => json({ refresh_token: 'r', scope: 'openid' }));
    expect(await exchangeCode(cfg, { code: 'c', verifier: 'v' }, noScope as never)).toEqual({
      ok: false,
      reason: 'wrong_scope',
    });
    const noRefresh = vi.fn(async () => json({ scope: GOOGLE_SCOPE }));
    expect(await exchangeCode(cfg, { code: 'c', verifier: 'v' }, noRefresh as never)).toEqual({
      ok: false,
      reason: 'no_refresh_token',
    });
    const bad = vi.fn(async () => json({ error: 'invalid_grant' }, 400));
    expect(await exchangeCode(cfg, { code: 'c', verifier: 'v' }, bad as never)).toEqual({
      ok: false,
      reason: 'failed',
    });
  });
});

describe('token refresh', () => {
  it('returns an access token', async () => {
    const f = vi.fn(async () => json({ access_token: 'at' }));
    expect(await refreshAccessToken(cfg, 'r', f as never)).toEqual({ ok: true, accessToken: 'at' });
  });
  it('distinguishes invalid_grant from other failures', async () => {
    const revoked = vi.fn(async () => json({ error: 'invalid_grant' }, 400));
    expect(await refreshAccessToken(cfg, 'r', revoked as never)).toEqual({
      ok: false,
      reason: 'invalid_grant',
    });
    const down = vi.fn(async () => json({}, 503));
    expect(await refreshAccessToken(cfg, 'r', down as never)).toEqual({
      ok: false,
      reason: 'failed',
    });
    const boom = vi.fn(async () => {
      throw new Error('network');
    });
    expect(await refreshAccessToken(cfg, 'r', boom as never)).toEqual({
      ok: false,
      reason: 'failed',
    });
  });
  it('revoke is best effort', async () => {
    expect(await revokeToken('t', vi.fn(async () => json({})) as never)).toBe(true);
    expect(
      await revokeToken(
        't',
        vi.fn(async () => {
          throw new Error('x');
        }) as never,
      ),
    ).toBe(false);
  });
});

describe('Calendar event payload', () => {
  it('has no attendees, a hangoutsMeet createRequest, and a 60 minute window', () => {
    const now = new Date('2026-03-01T10:00:00Z');
    const p = buildEventPayload({ service: 'Hifz', now });
    expect(p).not.toHaveProperty('attendees');
    expect(p.summary).toBe('Noor lesson — Hifz');
    expect(p.start.dateTime).toBe('2026-03-01T10:00:00.000Z');
    expect(p.end.dateTime).toBe('2026-03-01T11:00:00.000Z');
    expect(p.conferenceData.createRequest.conferenceSolutionKey).toEqual({ type: 'hangoutsMeet' });
    expect(p.conferenceData.createRequest.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(
      buildEventPayload({ service: 'Hifz', now }).conferenceData.createRequest.requestId,
    ).not.toBe(p.conferenceData.createRequest.requestId);
  });

  it('posts with conferenceDataVersion=1 and sendUpdates=none, and reads hangoutLink', async () => {
    expect(EVENTS_URL).toContain('conferenceDataVersion=1');
    expect(EVENTS_URL).toContain('sendUpdates=none');
    const f = vi.fn(async () => json({ hangoutLink: 'https://meet.google.com/abc-defg-hij' }));
    const r = await createMeetLink('at', { service: 'Hifz' }, f as never);
    expect(r).toEqual({ ok: true, url: 'https://meet.google.com/abc-defg-hij' });
    const init = (f.mock.calls[0] as unknown[])[1] as RequestInit;
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer at');
    expect(String(init.body)).not.toContain('attendees');
  });

  it('refuses a link that is not a Meet URL, and survives errors', async () => {
    const evil = vi.fn(async () => json({ hangoutLink: 'https://evil.example/x' }));
    expect(await createMeetLink('at', { service: 's' }, evil as never)).toEqual({
      ok: false,
      reason: 'no_link',
    });
    const none = vi.fn(async () => json({}));
    expect(await createMeetLink('at', { service: 's' }, none as never)).toEqual({
      ok: false,
      reason: 'no_link',
    });
    const err = vi.fn(async () => json({}, 403));
    expect(await createMeetLink('at', { service: 's' }, err as never)).toEqual({
      ok: false,
      reason: 'failed',
    });
  });
});

describe('createMeetForTeacher', () => {
  it('is a clean "not_configured" with no config, touching nothing', async () => {
    const s = store();
    const f = vi.fn();
    expect(
      await createMeetForTeacher('u', 'svc', { config: null, store: s, fetchImpl: f as never }),
    ).toEqual({
      ok: false,
      reason: 'not_configured',
    });
    expect(s.load).not.toHaveBeenCalled();
    expect(f).not.toHaveBeenCalled();
  });

  it('is "not_connected" when the teacher has no token', async () => {
    const f = vi.fn();
    expect(
      await createMeetForTeacher('u', 's', {
        config: cfg,
        store: store(null),
        fetchImpl: f as never,
      }),
    ).toEqual({
      ok: false,
      reason: 'not_connected',
    });
    expect(f).not.toHaveBeenCalled();
  });

  it('refreshes, creates the event, and returns the link', async () => {
    const f = vi.fn(async (url: string) =>
      url.includes('oauth2.googleapis.com')
        ? json({ access_token: 'at' })
        : json({ hangoutLink: 'https://meet.google.com/aaa-bbbb-ccc' }),
    );
    expect(
      await createMeetForTeacher('u', 'Hifz', {
        config: cfg,
        store: store(),
        fetchImpl: f as never,
      }),
    ).toEqual({
      ok: true,
      url: 'https://meet.google.com/aaa-bbbb-ccc',
    });
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('marks the connection invalid on invalid_grant and reports it', async () => {
    const s = store();
    const f = vi.fn(async () => json({ error: 'invalid_grant' }, 400));
    expect(
      await createMeetForTeacher('u', 's', { config: cfg, store: s, fetchImpl: f as never }),
    ).toEqual({
      ok: false,
      reason: 'revoked',
    });
    expect(s.markInvalid).toHaveBeenCalledWith('u');
  });

  it('degrades to "failed" on Calendar errors and thrown exceptions, never throwing', async () => {
    const cal = vi.fn(async (url: string) =>
      url.includes('oauth2') ? json({ access_token: 'at' }) : json({}, 500),
    );
    expect(
      await createMeetForTeacher('u', 's', {
        config: cfg,
        store: store(),
        fetchImpl: cal as never,
      }),
    ).toEqual({ ok: false, reason: 'failed' });
    const boom = {
      load: vi.fn(async () => {
        throw new Error('db');
      }),
      markInvalid: vi.fn(),
    };
    expect(
      await createMeetForTeacher('u', 's', {
        config: cfg,
        store: boom,
        fetchImpl: vi.fn() as never,
      }),
    ).toEqual({ ok: false, reason: 'failed' });
  });
});
