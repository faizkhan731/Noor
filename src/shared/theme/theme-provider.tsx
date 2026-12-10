'use client';

import { ThemeProvider as NextThemesProvider } from 'next-themes';
import type { ComponentProps } from 'react';

/**
 * One theme, light ivory + emerald + gold, for every visitor on every page
 * (ADR-012, which reverses ADR-009's Layl-only). `forcedTheme="light"` ignores
 * any `localStorage.theme = 'dark'` a visitor picked up while Layl was live, so
 * nobody is stranded on the retired palette. The `.dark` token block still
 * exists in globals.css, unreferenced, so a dark theme can return without
 * rebuilding the token file.
 */
export function ThemeProvider({ children, ...props }: ComponentProps<typeof NextThemesProvider>) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="light"
      forcedTheme="light"
      enableSystem={false}
      disableTransitionOnChange
      {...props}
    >
      {children}
    </NextThemesProvider>
  );
}
