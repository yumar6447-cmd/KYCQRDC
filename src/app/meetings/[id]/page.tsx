import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { PortalShell } from '@/components/PortalShell';
import { LiveKitMeetingRoom } from '@/components/LiveKitMeetingRoom';

async function MeetingRoomContent({
  paramsPromise,
}: {
  paramsPromise: Promise<{ id: string }>;
}) {
  const { id: meetingId } = await paramsPromise;
  if (!isSupabaseConfigured()) redirect('/login');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, full_name, membership_no, role_type')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!profile) redirect('/login');

  const { data: meeting } = await supabase
    .from('meetings')
    .select('id, title, mode')
    .eq('id', meetingId)
    .maybeSingle();

  const backHref =
    profile.role_type === 'super_admin'
      ? '/admin/governance'
      : profile.role_type === 'executive'
      ? '/executive/meetings'
      : '/member/meetings';

  return (
    <PortalShell
      title="Online Meeting Room (LiveKit)"
      roleBadge={profile.membership_no ?? profile.role_type}
      userName={profile.full_name}
    >
      {!meeting ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
          Meeting not found.
        </div>
      ) : (
        <LiveKitMeetingRoom
          meetingId={meeting.id}
          meetingTitle={meeting.title}
          backHref={backHref}
        />
      )}
    </PortalShell>
  );
}

export default function MeetingRoomPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <MeetingRoomContent paramsPromise={params} />
    </Suspense>
  );
}
