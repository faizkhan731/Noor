import { DashboardShell } from '@/shared/layout/dashboard-shell';

/**
 * This was `PublicShell` plus a comment saying the real shell arrived in M4. It
 * did not, and the consequence was that `/dashboard/requests`,
 * `/dashboard/reviews/new` and `/dashboard/settings` had no link pointing at
 * them from anywhere in the product — reachable only by typing the URL.
 */
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <DashboardShell>{children}</DashboardShell>;
}
