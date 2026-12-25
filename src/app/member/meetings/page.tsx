import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { PortalShell } from '@/components/PortalShell';

async function MemberMeetingsContent() {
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

  const [{ data: meetings }, { data: invites }, { data: attendance }] = await Promise.all([
    supabase.from('meetings').select('*').order('scheduled_at', { ascending: false }).limit(20),
    supabase.from('meeting_invitations').select('meeting_id').eq('profile_id', profile.id),
    supabase.from('meeting_attendance').select('*').eq('profile_id', profile.id),
  ]);

  const invitedIds = new Set((invites ?? []).map((i) => i.meeting_id));

  return (
    <PortalShell
      title="Meetings, Agendas & Minutes"
      roleBadge={profile.membership_no ?? 'Member'}
      userName={profile.full_name}
    >
      <div className="mb-4">
        <Link href="/member" className="text-xs font-semibold text-[var(--brand-green)] hover:underline">
          ← Back to Member Portal
        </Link>
      </div>

      <div className="space-y-4">
        {(meetings ?? []).map((m) => {
          const isInvited = invitedIds.has(m.id) || profile.role_type === 'super_admin';
          const att = (attendance ?? []).find((a) => a.meeting_id === m.id);
          return (
            <article key={m.id} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900">{m.title}</h2>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold uppercase text-[var(--brand-green)]">
                  {m.meeting_type} · {m.mode}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Scheduled: {new Date(m.scheduled_at).toLocaleString()}
                {att ? ` · Your Attendance: ${att.status.replace('_', ' ')}` : ''}
              </p>
              <p className="text-sm text-slate-700 whitespace-pre-line">{m.agenda}</p>
              {m.minutes_text && (
                <div className="mt-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
                  <p className="font-bold text-slate-900">Minutes:</p>
                  <p className="mt-1 whitespace-pre-line">{m.minutes_text}</p>
                </div>
              )}
              {(m.mode === 'online' || m.mode === 'hybrid') && isInvited && (
                <div className="pt-2">
                  <Link
                    href={`/api/livekit/token?meetingId=${m.id}`}
                    className="inline-block rounded-lg bg-[var(--brand-green)] px-3.5 py-1.5 text-xs font-semibold text-white"
                  >
                    Open Online Meeting Room (LiveKit)
                  </Link>
                </div>
              )}
            </article>
          );
        })}
        {(meetings ?? []).length === 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
            No meetings scheduled yet.
          </div>
        )}
      </div>
    </PortalShell>
  );
}

export default function MemberMeetingsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <MemberMeetingsContent />
    </Suspense>
  );
}
