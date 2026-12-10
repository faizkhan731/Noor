import type { Role } from '@/lib/auth/redirect';

export type DashboardNavItem = {
  label: string;
  href: string;
  /** lucide-react icon name, resolved by the sidebar. Kept as a string so this
   *  module stays free of JSX and can be imported by a server component. */
  icon: DashboardIcon;
  /** Which counter, if any, renders as a badge beside this item. */
  badge?:
    | 'unreadMessages'
    | 'openApplications'
    | 'openRequests'
    | 'unreadNotifications'
    | 'openContactMessages';
};

export type DashboardIcon =
  | 'home'
  | 'user'
  | 'edit'
  | 'search'
  | 'bookmark'
  | 'alert'
  | 'inbox'
  | 'mail'
  | 'send'
  | 'clipboard'
  | 'bell'
  | 'settings'
  | 'shield'
  | 'users'
  | 'star'
  | 'flag'
  | 'chart'
  | 'graduation'
  | 'handshake'
  | 'quote'
  | 'map'
  | 'scroll';

export type DashboardNavSection = { title?: string; items: DashboardNavItem[] };

/**
 * The dashboard's navigation, defined once.
 *
 * Before this existed, `(dashboard)/layout.tsx` was the public site's shell with
 * a comment promising a real one "in M4" — so every dashboard route was reachable
 * only by typing its URL. The same failure had already happened once with the
 * admin console (see the note in `app/(admin)/admin/page.tsx`): a page that
 * ships with no link into it is, for every practical purpose, a page that did
 * not ship.
 *
 * Role decides the list. Not because hiding a link is security — it is not, and
 * `requireRole` plus RLS are what actually stop a seeker opening the verification
 * queue — but because a menu of things you are about to be refused is a bad menu.
 */
export function dashboardNav(role: Role): DashboardNavSection[] {
  if (role === 'admin' || role === 'moderator') {
    return [
      {
        items: [
          { label: 'Overview', href: '/admin', icon: 'chart' },
          { label: 'Verification', href: '/admin/verification', icon: 'shield' },
          { label: 'Reports', href: '/admin/reports', icon: 'flag' },
          {
            label: 'Contact inbox',
            href: '/admin/messages',
            icon: 'mail',
            badge: 'openContactMessages',
          },
        ],
      },
      {
        title: 'Manage',
        items: [
          { label: 'People', href: '/admin/users', icon: 'users' },
          { label: 'Teachers', href: '/admin/scholars', icon: 'graduation' },
          { label: 'Engagements', href: '/admin/bookings', icon: 'handshake' },
          { label: 'Requests', href: '/admin/requests', icon: 'clipboard' },
          { label: 'Reviews', href: '/admin/reviews', icon: 'star' },
          { label: 'Testimonials', href: '/admin/testimonials', icon: 'quote' },
          { label: 'Cities', href: '/admin/cities', icon: 'map' },
        ],
      },
      {
        /*
          The audit log gets its own group rather than joining "Manage", because
          it is the one console surface that cannot change anything — `audit_log`
          has no client write path at all, and `read_audit_log()` contains no
          write statement (migration 0037). Filing it under "Manage" would put a
          read-only record next to six things that mutate.
        */
        title: 'Records',
        items: [{ label: 'Audit log', href: '/admin/audit', icon: 'scroll' }],
      },
      {
        title: 'Your account',
        items: [
          {
            label: 'Notifications',
            href: '/dashboard/notifications',
            icon: 'bell',
            badge: 'unreadNotifications',
          },
          { label: 'Settings', href: '/dashboard/settings', icon: 'settings' },
        ],
      },
    ];
  }

  if (role === 'scholar') {
    return [
      {
        items: [
          { label: 'Dashboard', href: '/dashboard', icon: 'home' },
          { label: 'My profile', href: '/dashboard/profile', icon: 'user' },
          { label: 'Edit profile', href: '/dashboard/profile/edit', icon: 'edit' },
        ],
      },
      {
        title: 'Work',
        items: [
          { label: 'Find work', href: '/dashboard/opportunities', icon: 'search' },
          {
            label: 'Applications',
            href: '/dashboard/applications',
            icon: 'send',
            badge: 'openApplications',
          },
          { label: 'Enquiries', href: '/dashboard/requests', icon: 'clipboard' },
          { label: 'Reviews', href: '/dashboard/reviews', icon: 'star' },
        ],
      },
      {
        title: 'Inbox',
        items: [
          {
            label: 'Messages',
            href: '/dashboard/messages',
            icon: 'inbox',
            badge: 'unreadMessages',
          },
          {
            label: 'Notifications',
            href: '/dashboard/notifications',
            icon: 'bell',
            badge: 'unreadNotifications',
          },
          { label: 'Settings', href: '/dashboard/settings', icon: 'settings' },
        ],
      },
    ];
  }

  return [
    {
      items: [
        { label: 'Dashboard', href: '/dashboard', icon: 'home' },
        { label: 'Search teachers', href: '/scholars', icon: 'search' },
        { label: 'Saved profiles', href: '/dashboard/saved', icon: 'bookmark' },
        { label: 'Saved searches', href: '/dashboard/saved-searches', icon: 'alert' },
      ],
    },
    {
      title: 'Your needs',
      items: [
        {
          label: 'My requests',
          href: '/dashboard/my-requests',
          icon: 'clipboard',
          badge: 'openRequests',
        },
        { label: 'Enquiries', href: '/dashboard/requests', icon: 'send' },
        { label: 'Reviews', href: '/dashboard/reviews', icon: 'star' },
      ],
    },
    {
      title: 'Inbox',
      items: [
        { label: 'Messages', href: '/dashboard/messages', icon: 'inbox', badge: 'unreadMessages' },
        {
          label: 'Notifications',
          href: '/dashboard/notifications',
          icon: 'bell',
          badge: 'unreadNotifications',
        },
        { label: 'Settings', href: '/dashboard/settings', icon: 'settings' },
      ],
    },
  ];
}
