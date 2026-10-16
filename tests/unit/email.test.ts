import { render, toPlainText } from '@react-email/render';
import { describe, expect, it } from 'vitest';

import { siteConfig } from '@/config/site';
import { renderEmail, subjectFor, type EmailKind } from '@/features/email/templates';

// Asserted against the configured origin rather than a literal host: the
// property under test is "absolute and rooted at us", which must hold whatever
// NEXT_PUBLIC_SITE_URL happens to be in the environment running the tests.
const ORIGIN = siteConfig.url;

/**
 * Email defects do not throw. They arrive as a broken layout in Outlook, a link
 * that resolves against the mail client, or a message that lands in spam because
 * it had no plain-text alternative — and none of that is visible from here.
 *
 * So these assert the properties that decide those outcomes.
 */
const base: { subject: string; body: string | null; url: string | null } = {
  subject: 'New enquiry',
  body: 'Someone asked about Tarawih',
  url: '/dashboard',
};

const html = (kind: EmailKind, over: Partial<typeof base> = {}) =>
  render(renderEmail({ kind, ...base, ...over }));

describe('email rendering', () => {
  it('produces a complete HTML document', async () => {
    const out = await html('booking_request');
    expect(out).toContain('<html');
    expect(out).toContain('</html>');
  });

  it('makes every link absolute', async () => {
    // A relative href in an email resolves against the mail client, not against
    // us. It is the single most common way a notification email dead-ends.
    const out = await html('booking_request', { url: '/dashboard/requests/abc' });
    expect(out).toContain(`${ORIGIN}/dashboard/requests/abc`);
    expect(out).not.toMatch(/href="\/[^/]/);
  });

  it('leaves an already-absolute URL alone', async () => {
    const out = await html('system', { url: `${ORIGIN}/faq` });
    expect(out).toContain(`${ORIGIN}/faq`);
    expect(out).not.toContain(`${ORIGIN}/${ORIGIN}`);
  });

  it('falls back to the site root when a notification carries no URL', async () => {
    const out = await html('system', { url: null });
    expect(out).toContain(ORIGIN);
  });

  it('lays out with tables, because Outlook renders through Word', async () => {
    const out = await html('booking_request');
    expect(out).toContain('<table');
    expect(out).not.toContain('display:flex');
    expect(out).not.toContain('display:grid');
  });

  it('carries no <style> block or class attributes', async () => {
    // Gmail strips <style> in some contexts and there is no cascade to lean on,
    // so everything has to be inline.
    const out = await html('review');
    expect(out).not.toMatch(/<style[\s>]/i);
    expect(out).not.toMatch(/class="/);
  });

  it('shows the destination in text as well as behind the button', async () => {
    // Corporate scanners rewrite hrefs; a recipient who cannot see where a link
    // goes is being asked to trust a rectangle.
    const out = await html('booking_request', { url: '/dashboard/requests/xyz' });
    const visible = toPlainText(out);
    expect(visible).toContain(`${ORIGIN}/dashboard/requests/xyz`);
  });

  it('yields a usable plain-text alternative', async () => {
    // Missing text/plain scores badly with spam filters and gives text-client
    // readers nothing at all.
    const text = toPlainText(await html('booking_request'));
    expect(text.length).toBeGreaterThan(40);
    expect(text).toContain('Someone asked about Tarawih');
    expect(text).not.toContain('<');
  });

  it('states why the mail was received, in every kind', async () => {
    for (const kind of [
      'booking_request',
      'booking_update',
      'message',
      'review',
      'verification',
      'system',
    ] as EmailKind[]) {
      const text = toPlainText(await html(kind));
      expect(text, kind).toMatch(/You received this because/);
      expect(text, kind).toContain('/dashboard/settings');
    }
  });

  it('repeats the body rather than composing new prose', async () => {
    // The in-app notification is already written to respect TS-1. Writing a
    // different sentence here would be a second place to get contact gating
    // wrong, in the one channel we cannot retract.
    const out = await html('booking_request', { body: 'A seeker in Lucknow needs an Imam' });
    expect(toPlainText(out)).toContain('A seeker in Lucknow needs an Imam');
  });

  it('falls back to the subject when the notification had no body', async () => {
    const text = toPlainText(await html('verification', { body: null }));
    expect(text).toContain('New enquiry');
  });

  it('escapes user-controlled text rather than interpolating it', async () => {
    const out = await html('review', { body: '<img src=x onerror=alert(1)>' });
    expect(out).not.toContain('<img src=x');
    expect(out).toContain('&lt;img');
  });
});

describe('subjectFor', () => {
  it('names the kind where the subject alone would be ambiguous', () => {
    expect(subjectFor({ kind: 'booking_request', subject: 'Tarawih' })).toBe(
      'New enquiry — Tarawih',
    );
    expect(subjectFor({ kind: 'message', subject: 'anything' })).toBe('New message on Noor');
  });

  it('passes the notification title straight through otherwise', () => {
    expect(subjectFor({ kind: 'review', subject: 'You have a new review' })).toBe(
      'You have a new review',
    );
  });

  it('never prefixes with the product name — the sender already says it', () => {
    for (const kind of ['booking_request', 'message', 'review', 'system'] as EmailKind[]) {
      expect(subjectFor({ kind, subject: 'Something happened' })).not.toMatch(/^Noor[:—-]/);
    }
  });
});
