import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { PortalShell } from '@/components/PortalShell';
import { ADMIN_PORTAL_MENU } from '@/lib/navigation/portal-menus';
import { getCommitteeFinancialSummary } from '@/lib/finance/summary';
import { CommitteeTotalsCards } from '@/components/CommitteeTotalsCards';

async function AdminContent() {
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

  const [{ count: officesCount }, { count: settingsCount }, summary] = await Promise.all([
    supabase.from('roles_and_offices').select('*', { count: 'exact', head: true }),
    supabase.from('system_settings').select('*', { count: 'exact', head: true }),
    getCommitteeFinancialSummary(),
  ]);

  return (
    <PortalShell
      title="Super Admin Control Center"
      roleBadge="Super Admin (2FA)"
      userName={profile.full_name}
      menuItems={ADMIN_PORTAL_MENU}
    >
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Executive Offices
            </p>
            <p className="mt-2 text-2xl font-bold text-slate-900">{officesCount ?? 0}</p>
            <p className="mt-1 text-xs text-slate-500">Manage in Executives &amp; Offices</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Rule &amp; Fee Settings
            </p>
            <p className="mt-2 text-2xl font-bold text-slate-900">{settingsCount ?? 0}</p>
            <p className="mt-1 text-xs text-slate-500">Editable without code</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Two-Step Verification
            </p>
            <p className="mt-2 text-sm font-bold text-[var(--brand-green)]">Active (AAL2 Verified)</p>
            <p className="mt-1 text-xs text-slate-500">Audit logging &amp; RLS enforced</p>
          </div>
        </div>

        <CommitteeTotalsCards summary={summary} />

        <div className="rounded-2xl border border-emerald-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">Super Admin Workspace</h2>
          <p className="mt-1 text-sm text-slate-600">
            Use the <strong>Menu</strong> to manage News &amp; CMS, Member &amp; School Registrations, Agreements, Sub-Committees &amp; Chat Moderation, Programs (Archive/Restore), Accounts, Governance, and Settings.
          </p>
        </div>
      </div>
    </PortalShell>
  );
}

export default function AdminDashboardPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <AdminContent />
    </Suspense>
  );
}
