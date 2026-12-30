import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { PortalShell } from '@/components/PortalShell';
import { ADMIN_PORTAL_MENU } from '@/lib/navigation/portal-menus';
import { AdminInterviewsClient, type AdminInterviewRow } from '@/components/AdminInterviewsClient';

async function AdminInterviewsContent() {
  if (!isSupabaseConfigured()) redirect('/login');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, role_type')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!profile || profile.role_type !== 'super_admin') redirect('/login');

  const db = createAdminClient() ?? supabase;
  const [{ data: applications }, { data: panelMembers }, { data: interviews }, { data: reqSetting }] =
    await Promise.all([
      db
        .from('member_applications')
        .select('id, full_name, email, status, is_under_18')
        .in('status', ['pending', 'interview_scheduled', 'interview_completed'])
        .order('created_at', { ascending: true }),
      db
        .from('profiles')
        .select('id, full_name, membership_no, role_type')
        .eq('status', 'active')
        .in('role_type', ['member', 'executive'])
        .order('full_name'),
      db
        .from('member_interviews')
        .select('*, member_applications ( full_name, email, is_under_18 )')
        .order('scheduled_at', { ascending: true }),
      db
        .from('system_settings')
        .select('value')
        .eq('key', 'interview_required_before_approval')
        .maybeSingle(),
    ]);

  const memberNameMap = new Map((panelMembers ?? []).map((m) => [m.id, m.full_name]));
  const interviewRequired = (reqSetting?.value as { enabled?: boolean } | null)?.enabled ?? true;

  const rows: AdminInterviewRow[] = (interviews ?? []).map((iv) => {
    const app = iv.member_applications as {
      full_name?: string;
      email?: string;
      is_under_18?: boolean;
    } | null;
    const ids = (iv.panel_member_ids ?? []) as string[];
    return {
      id: iv.id,
      application_id: iv.application_id,
      applicant_name: app?.full_name ?? 'Applicant',
      applicant_email: app?.email ?? '',
      is_under_18: Boolean(app?.is_under_18),
      scheduled_at: iv.scheduled_at,
      venue_or_link: iv.venue_or_link,
      is_online: Boolean(iv.is_online),
      what_to_bring: iv.what_to_bring ?? null,
      contact_person: iv.contact_person ?? null,
      contact_phone: iv.contact_phone ?? null,
      panel_names: ids.map((id) => memberNameMap.get(id)).filter(Boolean) as string[],
      applicant_response: iv.applicant_response,
      reschedule_reason: iv.reschedule_reason ?? null,
      requested_time_note: iv.requested_time_note ?? null,
      status: iv.status,
      outcome: iv.outcome ?? null,
      outcome_notes: iv.outcome_notes ?? null,
    };
  });

  return (
    <PortalShell
      title="New Member Interviews"
      roleBadge="Super Admin"
      userName={profile.full_name}
      menuItems={ADMIN_PORTAL_MENU}
    >
      <div className="mb-4">
        <Link href="/admin/members" className="text-xs font-semibold text-[var(--brand-green)] hover:underline">
          ← Back to Members &amp; Applications
        </Link>
      </div>

      <AdminInterviewsClient
        applications={applications ?? []}
        panelMembers={panelMembers ?? []}
        interviews={rows}
        interviewRequired={interviewRequired}
      />
    </PortalShell>
  );
}

export default function AdminInterviewsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <AdminInterviewsContent />
    </Suspense>
  );
}
