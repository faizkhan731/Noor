import { DashboardShell } from '@/shared/layout/dashboard-shell';

/**
 * The admin console shares the dashboard shell rather than having its own.
 *
 * The sidebar's contents are role-derived (`dashboardNav`), so staff get the
 * verification queue, moderation and the management pages while everyone else
 * gets their own list — one component, one place for the active-route logic, and
 * no second sidebar to drift out of step with this one.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <DashboardShell>{children}</DashboardShell>;
}
