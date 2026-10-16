import { siteConfig } from '@/config/site';

import { CRESCENT_PATH, KHATIM_POINTS, OG_PALETTE, OG_SIZE } from './og-theme';

/**
 * The shared Open Graph card frame (docs/05 §3 puts this at `lib/seo/og.tsx`).
 *
 * Satori is not a browser. Three constraints shape everything below, and each one
 * is a real limitation rather than a style choice:
 *
 *  1. **No CSS custom properties, no OKLCH.** Colours arrive as literal hex from
 *     `og-theme.ts`, which derives them from the token file's own OKLCH literals
 *     and is guarded against drift by `tests/unit/og-theme.test.ts`.
 *  2. **One font weight.** `next/og` bundles `Geist-Regular.ttf` and uses it when
 *     no `fonts` option is passed — Geist being exactly the product's
 *     `--font-sans`, so the card is set in the real UI face. The *display* face
 *     (Fraunces) cannot be reached: `next/font/google` hands Next a woff2, and
 *     Satori reads only ttf/otf/woff. Rather than fake the serif with a
 *     synthesised weight, hierarchy here comes from size, colour and space. If
 *     the serif matters enough later, the fix is to commit a Fraunces ttf and
 *     pass it in `fonts` — not to reach for a different sans.
 *  3. **`div` defaults to flex.** Every container states its direction anyway,
 *     because an implicit row is how a Satori layout silently collapses.
 *
 * Composition, not configuration: callers pass the pieces and this owns the
 * frame, so every card in the product is the same object at thumbnail size.
 */

type CardProps = {
  /** Small, tracked, gold. The category of thing this is. */
  overline?: string;
  /** The one line a reader sees at feed size. Truncated, never wrapped away. */
  title: string;
  /** One supporting sentence. */
  subtitle?: string | null;
  /** Short factual chips — location, experience, rating. Never a claim. */
  facts?: string[];
  /** The single emphasised chip, e.g. a verification tier. Gold, once. */
  badge?: string | null;
};

/** Satori has no reliable `text-overflow`, so length is decided here. */
function clamp(value: string, max: number): string {
  const trimmed = value.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max - 1).trimEnd()}…`;
}

/**
 * Title size steps down as the name gets longer, so a 44-character name still
 * fits on two lines instead of overflowing the card silently.
 */
function titleSize(title: string): number {
  if (title.length <= 22) return 84;
  if (title.length <= 34) return 68;
  return 54;
}

export function OgCard({ overline, title, subtitle, facts = [], badge }: CardProps) {
  const shortTitle = clamp(title, 62);

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: 72,
        backgroundColor: OG_PALETTE.background,
        // Stands in for --gradient-dawn in Layl. Linear only: Satori's
        // radial-gradient support is partial and fails quietly.
        backgroundImage: `linear-gradient(150deg, ${OG_PALETTE.surface} 0%, ${OG_PALETTE.background} 55%, ${OG_PALETTE.background} 100%)`,
        color: OG_PALETTE.foreground,
      }}
    >
      {/* ── Masthead ─────────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
        <svg width={52} height={52} viewBox="0 0 32 32" fill="none">
          <path d={CRESCENT_PATH} fill={OG_PALETTE.accent} />
          <polygon points={KHATIM_POINTS} fill={OG_PALETTE.accent} opacity={0.9} />
        </svg>
        <div style={{ display: 'flex', fontSize: 40, letterSpacing: -0.5 }}>{siteConfig.name}</div>
        {overline ? (
          <div
            style={{
              display: 'flex',
              marginInlineStart: 'auto',
              fontSize: 22,
              letterSpacing: 3,
              textTransform: 'uppercase',
              color: OG_PALETTE.accent,
            }}
          >
            {clamp(overline, 34)}
          </div>
        ) : null}
      </div>

      {/* ── Subject ──────────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
        <div
          style={{
            display: 'flex',
            fontSize: titleSize(shortTitle),
            lineHeight: 1.08,
            letterSpacing: -1.5,
          }}
        >
          {shortTitle}
        </div>

        {subtitle ? (
          <div
            style={{
              display: 'flex',
              fontSize: 30,
              lineHeight: 1.35,
              color: OG_PALETTE.subtleForeground,
            }}
          >
            {clamp(subtitle, 120)}
          </div>
        ) : null}

        {badge || facts.length > 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 6 }}>
            {badge ? (
              <div
                style={{
                  display: 'flex',
                  paddingTop: 10,
                  paddingBottom: 10,
                  paddingInlineStart: 22,
                  paddingInlineEnd: 22,
                  borderRadius: 999,
                  backgroundColor: OG_PALETTE.accentSubtle,
                  color: OG_PALETTE.accentOnSubtle,
                  fontSize: 24,
                }}
              >
                {clamp(badge, 30)}
              </div>
            ) : null}
            {facts.slice(0, 3).map((fact) => (
              <div
                key={fact}
                style={{
                  display: 'flex',
                  paddingTop: 10,
                  paddingBottom: 10,
                  paddingInlineStart: 22,
                  paddingInlineEnd: 22,
                  borderRadius: 999,
                  border: `1px solid ${OG_PALETTE.border}`,
                  color: OG_PALETTE.mutedForeground,
                  fontSize: 24,
                }}
              >
                {clamp(fact, 32)}
              </div>
            ))}
          </div>
        ) : null}
      </div>

      {/* ── Footer: the gold rule, then the domain ───────────────────────── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div
          style={{
            display: 'flex',
            height: 2,
            width: '100%',
            backgroundImage: `linear-gradient(90deg, transparent, ${OG_PALETTE.accent} 18%, ${OG_PALETTE.accentOnSubtle} 50%, ${OG_PALETTE.accent} 82%, transparent)`,
          }}
        />
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: 24,
            color: OG_PALETTE.mutedForeground,
          }}
        >
          <div style={{ display: 'flex' }}>{hostname()}</div>
          <div style={{ display: 'flex', color: OG_PALETTE.primary }}>
            Credentials reviewed by hand
          </div>
        </div>
      </div>
    </div>
  );
}

/** The bare host, so a card never advertises `http://localhost:3100`'s scheme. */
function hostname(): string {
  try {
    return new URL(siteConfig.url).host;
  } catch {
    return siteConfig.name.toLowerCase();
  }
}

export { OG_SIZE };
