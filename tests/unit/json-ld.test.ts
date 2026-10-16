import { describe, expect, it } from 'vitest';

import { jsonLdScript } from '@/lib/seo/json-ld';

/**
 * `dangerouslySetInnerHTML` appears in exactly five places in this app, and every
 * one of them is a JSON-LD block built by `jsonLdScript`. That makes this
 * function the whole of the HTML-injection surface — React escapes everything
 * else — and the content flowing through it is scholar-controlled: names,
 * headlines, bios, review text.
 *
 * Inside `<script type="application/ld+json">` the browser does not parse the
 * body as JavaScript. Only one sequence matters: `</script`, which ends the
 * element wherever it appears. Escaping every `<` closes that off completely,
 * which is why the implementation is one `.replace()` and not a sanitiser.
 *
 * This also matters more than it normally would because the app cannot ship a
 * nonce-based CSP (ADR-002) — there is no second line of defence here.
 */
describe('jsonLdScript', () => {
  it('escapes the closing-tag sequence so a bio cannot break out', () => {
    const out = jsonLdScript({
      name: 'Hafiz </script><script>alert(document.cookie)</script>',
    });

    expect(out).not.toContain('</script>');
    expect(out).toContain('\\u003c/script');
  });

  it('escapes every < , not just the ones that look dangerous', () => {
    const out = jsonLdScript({ bio: 'a < b, and <img src=x onerror=alert(1)>' });
    expect(out).not.toMatch(/</);
  });

  it('is case-insensitive by construction, since it never matches on tag names', () => {
    // `</ScRiPt>` defeats a naive string replace of the literal "</script>".
    const out = jsonLdScript({ name: '</ScRiPt><SCRIPT>alert(1)</SCRIPT>' });
    expect(out).not.toMatch(/</);
  });

  it('leaves legitimate content intact and still parses as JSON', () => {
    const data = {
      '@context': 'https://schema.org',
      name: 'Hafiz Bilal Ahmed',
      description: 'Hifz revision & Tarawih — "patient, unhurried"',
    };
    const out = jsonLdScript(data);

    // Unescaping is what the JSON parser does anyway; the round trip must be lossless.
    expect(JSON.parse(out)).toEqual(data);
  });

  it('survives nested user content several levels deep', () => {
    const out = jsonLdScript({
      alumniOf: [{ '@type': 'EducationalOrganization', name: '</script>evil' }],
    });
    expect(out).not.toContain('</script>');
  });
});
