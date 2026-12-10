# ADR-013 — Madinah green, redesign v3

Status: accepted. Refines ADR-012 (light ivory / emerald / gold); the light-only decision stands.

## Decision

The approved "Noor redesign v3" replaces the warm cream/sand ground with a cool off-white and sharpens the
emerald and gold. Contrast is still enforced by `tests/unit/contrast.test.ts`; no threshold was loosened.

| Role | Hex | Token |
| --- | --- | --- |
| Page ground | `#f6f8f3` | `--background` (sand-50) |
| Surface | `#ffffff` | `--surface` |
| Sunken | `#eef3ea` | `--surface-sunken` (sand-100) |
| Mint tint | `#e4f1ea` | `--tint`, `--primary-subtle` |
| Lines | `#dbe3d8` / `#cdd8ca` | `--border` / `--border-strong` |
| Ink | `#10231b` | `--foreground`, `--heading` |
| Secondary / muted text | `#34453d` / `#4a5b53` | `--subtle-foreground` / `--muted-foreground` |
| Primary green | `#0b6b4b` (dark `#064a35`, light `#12805c`) | emerald-700 / 800 / 600 |
| Gold | `#c19a3e`; text `#7a5c12`; on green `#ecd083` | gold-600 / gold-700 (`--accent-text`) / gold-400 |

Type: Fraunces 500 with tight tracking for display, **Figtree** for body (replaces Geist; `--font-figtree`),
Amiri for Arabic. Body is 18px / 1.6. Buttons: 56px default, 48px (`sm`) compact, radius 14px
(`--radius-lg`); cards radius 18px (`--radius-xl`).

Signature motifs: the **tile band** (`TileBand`, `tile-band` utility), the **pointed-arch photo frame**
(`ArchPhoto`, `arch-photo` utility, gold outline drawn over it), Arabic accent words in Amiri gold text, and
numerals in Fraunces gold (`type-numeral`).

## Consequences

- Photographs (`public/images/makkah-kaaba.jpg`, `madinah-nabawi.jpg`, by adliwahid, Wikimedia Commons,
  CC BY-SA 4.0) require attribution; it lives in the footer.
- Gold `#c19a3e` fails AA as text on the page; text uses `--accent-text` (`#7a5c12`).
- The `ink` band and Layl (retired) are unchanged.
- `app/global-error.tsx` keeps its own literal ivory colours (it cannot read tokens) and is measured separately.
