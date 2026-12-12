import type { Metadata } from 'next';
import { Suspense } from 'react';

import { DeleteAccount } from '@/features/account/components/delete-account';
import { GoogleMeetSettings } from '@/features/booking/components/google-meet-settings';
import { googleMeetReady } from '@/features/booking/video';
import { EmailPreference } from '@/features/account/components/email-preference';
import { createClient } from '@/lib/supabase/server';
import { requireUser } from '@/lib/auth/guards';
import { Mail } from 'lucide-react';

import { DashboardHeader } from '@/shared/layout/page-header';
import { Card, CardContent, CardIcon } from '@/shared/ui/card';
import { Skeleton } from '@/shared/ui/skeleton';

export const metadata: Metadata = {
  title: 'Settings',
  robots: { index: false, follow: false },
};

export default function SettingsPage(props: { searchParams: Promise<{ google?: string }> }) {
  return (
    <div className="max-w-3xl">
      <DashboardHeader
        overline="Your account"
        title="Settings"
        description="Your account, and how to leave."
      />
      <Suspense
        fallback={
          <div className="flex flex-col gap-6">
            <Skeleton className="h-40 w-full rounded-xl" />
            <Skeleton className="h-56 w-full rounded-xl" />
          </div>
        }
      >
        <Settings searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function Settings({ searchParams }: { searchParams: Promise<{ google?: string }> }) {
  const ctx = await requireUser('/dashboard/settings');
  const { google: flash } = await searchParams;
  const isTeacher = ctx.role !== 'seeker';
  const google = isTeacher ? await googleMeetReady() : null;

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from('profiles')
    .select('email_notifications')
    .eq('id', ctx.user.id)
    .maybeSingle();

  return (
    <div className="flex flex-col gap-6">
      {/*
        Deletion is the only thing on this page for now, and it is placed at the
        top rather than buried at the bottom of a long form. A deletion control
        that is hard to find is not a considerate default — it is an obstacle
        dressed as one.
      */}
      {google && (
        <GoogleMeetSettings
          configured={google.configured}
          connected={google.connected}
          flash={flash}
        />
      )}

      <EmailPreference initial={profile?.email_notifications ?? true} />

      <DeleteAccount />

      <Card variant="flat">
        <CardContent className="flex items-start gap-4 p-6">
          <CardIcon className="size-10">
            <Mail />
          </CardIcon>
          <p className="text-base leading-relaxed text-muted-foreground">
            For a copy of your data, or a deletion carried out on your behalf, write to{' '}
            <a
              href="mailto:privacy@noor.example"
              className="rounded-sm text-primary underline underline-offset-4"
            >
              privacy@noor.example
            </a>
            . We respond within 30 days, as the DPDP Act requires.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
