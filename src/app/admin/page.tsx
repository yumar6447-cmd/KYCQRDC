import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { PortalShell } from '@/components/PortalShell';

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

  const [{ count: officesCount }, { count: settingsCount }] = await Promise.all([
    supabase.from('roles_and_offices').select('*', { count: 'exact', head: true }),
    supabase.from('system_settings').select('*', { count: 'exact', head: true }),
  ]);

  return (
    <PortalShell title="Super Admin Control Center" roleBadge="Super Admin (2FA)" userName={profile.full_name}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Executive Offices
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900">{officesCount ?? 0}</p>
          <p className="mt-1 text-xs text-slate-500">Configurable in Phase 4</p>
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
        <Link
          href="/admin/cms"
          className="rounded-2xl border border-emerald-200 bg-white p-5 hover:border-[var(--brand-green)] transition-colors"
        >
          <p className="text-sm font-bold text-[var(--brand-green)]">News, Media &amp; CMS →</p>
          <p className="mt-1 text-xs text-slate-600">
            Publish news/announcements, manage media albums with child-consent verification, and review contact messages.
          </p>
        </Link>
        <Link
          href="/admin/members"
          className="rounded-2xl border border-emerald-200 bg-white p-5 hover:border-[var(--brand-green)] transition-colors"
        >
          <p className="text-sm font-bold text-[var(--brand-green)]">Member Applications &amp; Records →</p>
          <p className="mt-1 text-xs text-slate-600">
            Approve or reject new member applications (sends automatic emails), suspend, remove, or reinstate members.
          </p>
        </Link>
        <Link
          href="/admin/executives"
          className="rounded-2xl border border-emerald-200 bg-white p-5 hover:border-[var(--brand-green)] transition-colors"
        >
          <p className="text-sm font-bold text-[var(--brand-green)]">Executives, Tasks &amp; Reports →</p>
          <p className="mt-1 text-xs text-slate-600">
            Manage offices, assign 2-year tenures, assign tasks, create sub-committees, and review reports.
          </p>
        </Link>
        <Link
          href="/admin/programs"
          className="rounded-2xl border border-emerald-200 bg-white p-5 hover:border-[var(--brand-green)] transition-colors"
        >
          <p className="text-sm font-bold text-[var(--brand-green)]">Schools, Programs &amp; Scores →</p>
          <p className="mt-1 text-xs text-slate-600">
            Approve schools, manage programs, accept school program requests, and enter judges&apos; scores.
          </p>
        </Link>
        <Link
          href="/admin/accounts"
          className="rounded-2xl border border-emerald-200 bg-white p-5 hover:border-[var(--brand-green)] transition-colors"
        >
          <p className="text-sm font-bold text-[var(--brand-green)]">Accounts, Fees &amp; Audit →</p>
          <p className="mt-1 text-xs text-slate-600">
            Charge monthly dues, record payments, approve expenses, reverse mistakes, and export Excel reports.
          </p>
        </Link>
        <Link
          href="/admin/governance"
          className="rounded-2xl border border-emerald-200 bg-white p-5 hover:border-[var(--brand-green)] transition-colors"
        >
          <p className="text-sm font-bold text-[var(--brand-green)]">Meetings, Discipline, Q&amp;A &amp; Voting →</p>
          <p className="mt-1 text-xs text-slate-600">
            Schedule meetings, record attendance, manage discipline flags, moderate Q&amp;A, and open secret-ballot votes.
          </p>
        </Link>
        <Link
          href="/admin/settings"
          className="rounded-2xl border border-emerald-200 bg-white p-5 hover:border-[var(--brand-green)] transition-colors"
        >
          <p className="text-sm font-bold text-[var(--brand-green)]">Settings, Backups &amp; Audit Logs →</p>
          <p className="mt-1 text-xs text-slate-600">
            Edit any rule or fee without code, download JSON backups, and inspect immutable audit logs.
          </p>
        </Link>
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
