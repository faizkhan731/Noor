import type { ReactNode } from 'react';

import { siteConfig } from '@/config/site';

/**
 * The one email layout.
 *
 * Written as plain JSX with inline styles and a table, not with a component
 * library. `@react-email/components` is deprecated on npm with no named
 * successor, and taking a dead dependency into a launch was the wrong trade for
 * six templates that share a single layout. `@react-email/render` — which is
 * maintained, and does the part that is genuinely hard — still turns this into
 * HTML and a plain-text alternative.
 *
 * Email HTML is not web HTML. The constraints below are not stylistic:
 *
 *   - **Tables for layout.** Outlook renders through Word, which has no flexbox
 *     and no grid.
 *   - **Inline styles only.** Gmail strips `<style>` blocks in some contexts,
 *     and there is no cascade to rely on.
 *   - **No web fonts.** They are blocked or ignored almost everywhere; a font
 *     stack degrades honestly.
 *   - **No dark-mode media query.** Clients rewrite colours unpredictably, so
 *     the palette is chosen to survive being inverted rather than to fight it.
 *   - **Hex, not OKLCH.** Design tokens do not exist here; these are the sRGB
 *     values of the emerald and sand tokens, and the comment says which.
 */

const EMERALD_700 = '#1f6d52'; // --color-emerald-700
const SAND_900 = '#2b2a26'; // --color-sand-900
const SAND_600 = '#6f6b60'; // --color-sand-600
const SAND_200 = '#e6e1d6'; // --color-sand-200
const SAND_50 = '#faf8f3'; // --color-sand-50

const FONT_STACK =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

export type EmailLayoutProps = {
  /** Repeated as the preview line clients show beside the subject. */
  preview: string;
  heading: string;
  children: ReactNode;
  cta?: { label: string; href: string };
  /** Why this person received this. Every notification email states it. */
  reason: string;
};

export function EmailLayout({ preview, heading, children, cta, reason }: EmailLayoutProps) {
  return (
    <html lang="en">
      {/*
        eslint-disable-next-line @next/next/no-head-element --
        `next/head` belongs to a Next page. This is a standalone email document
        rendered to a string and handed to Resend; it never touches the router.
      */}
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="light" />
        <title>{heading}</title>
      </head>
      <body
        style={{
          margin: 0,
          padding: 0,
          backgroundColor: SAND_50,
          fontFamily: FONT_STACK,
          color: SAND_900,
          WebkitTextSizeAdjust: '100%',
        }}
      >
        {/*
          The preview text: shown in the inbox list next to the subject. Hidden
          in the body itself, because a client that ignores the hiding would
          otherwise render the sentence twice.
        */}
        <div
          style={{
            display: 'none',
            overflow: 'hidden',
            lineHeight: '1px',
            opacity: 0,
            maxHeight: 0,
            maxWidth: 0,
          }}
        >
          {preview}
        </div>

        <table
          role="presentation"
          width="100%"
          cellPadding={0}
          cellSpacing={0}
          style={{ backgroundColor: SAND_50, padding: '32px 16px' }}
        >
          <tbody>
            <tr>
              <td align="center">
                <table
                  role="presentation"
                  width="100%"
                  cellPadding={0}
                  cellSpacing={0}
                  style={{
                    maxWidth: '560px',
                    backgroundColor: '#ffffff',
                    borderRadius: '12px',
                    border: `1px solid ${SAND_200}`,
                  }}
                >
                  <tbody>
                    <tr>
                      <td style={{ padding: '28px 32px 0' }}>
                        <p
                          style={{
                            margin: 0,
                            fontSize: '18px',
                            fontWeight: 600,
                            letterSpacing: '-0.01em',
                            color: EMERALD_700,
                          }}
                        >
                          {siteConfig.name}
                        </p>
                      </td>
                    </tr>

                    <tr>
                      <td style={{ padding: '20px 32px 0' }}>
                        <h1
                          style={{
                            margin: 0,
                            fontSize: '22px',
                            lineHeight: '1.3',
                            fontWeight: 600,
                            color: SAND_900,
                          }}
                        >
                          {heading}
                        </h1>
                      </td>
                    </tr>

                    <tr>
                      <td
                        style={{
                          padding: '16px 32px 0',
                          fontSize: '15px',
                          lineHeight: '1.65',
                          color: SAND_900,
                        }}
                      >
                        {children}
                      </td>
                    </tr>

                    {cta && (
                      <tr>
                        <td style={{ padding: '24px 32px 0' }}>
                          {/*
                            A table-wrapped anchor, not a styled button element.
                            Outlook drops padding on inline elements, which turns
                            a button into an underlined word.
                          */}
                          <table role="presentation" cellPadding={0} cellSpacing={0}>
                            <tbody>
                              <tr>
                                <td
                                  style={{
                                    backgroundColor: EMERALD_700,
                                    borderRadius: '8px',
                                  }}
                                >
                                  <a
                                    href={cta.href}
                                    style={{
                                      display: 'inline-block',
                                      padding: '12px 22px',
                                      fontSize: '15px',
                                      fontWeight: 600,
                                      color: '#ffffff',
                                      textDecoration: 'none',
                                    }}
                                  >
                                    {cta.label}
                                  </a>
                                </td>
                              </tr>
                            </tbody>
                          </table>

                          {/*
                            The destination in full, below the button. Corporate
                            mail scanners rewrite hrefs, and a recipient who
                            cannot see where a link goes is being asked to trust
                            a rectangle.
                          */}
                          <p
                            style={{
                              margin: '14px 0 0',
                              fontSize: '12px',
                              lineHeight: '1.5',
                              color: SAND_600,
                              wordBreak: 'break-all',
                            }}
                          >
                            {cta.href}
                          </p>
                        </td>
                      </tr>
                    )}

                    <tr>
                      <td style={{ padding: '28px 32px 32px' }}>
                        <hr
                          style={{
                            border: 'none',
                            borderTop: `1px solid ${SAND_200}`,
                            margin: '0 0 16px',
                          }}
                        />
                        <p
                          style={{
                            margin: 0,
                            fontSize: '12px',
                            lineHeight: '1.6',
                            color: SAND_600,
                          }}
                        >
                          {reason} You can turn these off in{' '}
                          <a
                            href={`${siteConfig.url}/dashboard/settings`}
                            style={{ color: EMERALD_700 }}
                          >
                            your settings
                          </a>
                          .
                        </p>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </td>
            </tr>
          </tbody>
        </table>
      </body>
    </html>
  );
}
