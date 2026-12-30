import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { PortalShell } from '@/components/PortalShell';

async function PanelInterviewsContent() {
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

  const db = createAdminClient() ?? supabase;
  const { data: interviews } = await db
    .from('member_interviews')
    .select('*, member_applications ( full_name, email, phone, is_under_18 )')
    .contains('panel_member_ids', [profile.id])
    .order('scheduled_at', { ascending: true });

  const backHref = profile.role_type === 'executive' ? '/executive' : '/member';

  return (
    <PortalShell
      title="Interview Panel Assignments"
      roleBadge={profile.membership_no ?? 'Panel Member'}
      userName={profile.full_name}
    >
      <div className="mb-4">
        <Link href={backHref} className="text-xs font-semibold text-[var(--brand-green)] hover:underline">
          ← Back to Portal
        </Link>
      </div>

      <div className="space-y-4">
        {(interviews ?? []).map((iv) => {
          const app = iv.member_applications as {
            full_name?: string;
            email?: string;
            phone?: string;
            is_under_18?: boolean;
          } | null;
          return (
            <div key={iv.id} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900">{app?.full_name ?? 'Applicant'}</h2>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-[var(--brand-green)] capitalize">
                  {iv.status} · Applicant: {iv.applicant_response.replace('_', ' ')}
                </span>
              </div>
              <p className="text-slate-600">
                <strong>Date &amp; Time:</strong> {new Date(iv.scheduled_at).toLocaleString()} ·{' '}
                <strong>{iv.is_online ? 'Link:' : 'Venue:'}</strong> {iv.venue_or_link}
              </p>
              {iv.outcome && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="font-bold text-slate-800 capitalize">
                    Outcome: {iv.outcome.replace('_', ' ')}
                  </p>
                  {iv.outcome_notes && <p className="mt-1 text-slate-600">{iv.outcome_notes}</p>}
                </div>
              )}
            </div>
          );
        })}
        {(interviews ?? []).length === 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
            You are not assigned to any member interview panels yet.
          </div>
        )}
      </div>
    </PortalShell>
  );
}

export default function MemberInterviewsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <PanelInterviewsContent />
    </Suspense>
  );
}
