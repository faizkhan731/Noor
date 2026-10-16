'use client';

import { ThemeProvider as NextThemesProvider } from 'next-themes';
import type { ComponentProps } from 'react';

/**
 * One theme, Layl, for every visitor on every page (ADR-009). The redesign mixed
 * ivory pages with deep-emerald ink bands, which read as two different products;
 * forcing Layl gives one continuous emerald surface. `forcedTheme` ignores any
 * `localStorage.theme` left over from the old toggle, so a returning visitor
 * cannot be stranded on the retired ivory palette.
 */
export function ThemeProvider({ children, ...props }: ComponentProps<typeof NextThemesProvider>) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="dark"
      forcedTheme="dark"
      enableSystem={false}
      disableTransitionOnChange
      {...props}
    >
      {children}
    </NextThemesProvider>
  );
}
