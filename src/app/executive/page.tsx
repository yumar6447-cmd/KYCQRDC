import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { AlertTriangle, ClipboardList, FileText } from 'lucide-react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { PortalShell } from '@/components/PortalShell';
import { BankAccountCard } from '@/components/BankAccountCard';
import { hasAnySubCommittee } from '@/lib/sub-committees/access';
import { getExecutivePortalMenu } from '@/lib/navigation/portal-menus';
import { saveExecutiveReportAction, updateTaskStatusAction } from './actions';

async function ExecutiveContent() {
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
  const [{ data: tenures }, { data: tasks }, { data: reports }, { data: summaryRows }, { data: invoices }, { data: payments }, hasSubCommittee, { count: judgeCount }, { count: panelCount }] =
    await Promise.all([
      db
        .from('office_tenures')
        .select('*, roles_and_offices ( id, slug, name_en, duties_en )')
        .eq('profile_id', profile.id)
        .eq('is_active', true),
      db
        .from('tasks')
        .select('*')
        .eq('assigned_to_profile_id', profile.id)
        .order('due_date', { ascending: true }),
      db
        .from('executive_reports')
        .select('*, roles_and_offices ( name_en )')
        .eq('author_id', profile.id)
        .order('created_at', { ascending: false }),
      db.rpc('get_committee_financial_summary'),
      db
        .from('invoices_and_charges')
        .select('id, description, amount, net_amount, due_date, status')
        .eq('member_profile_id', profile.id)
        .order('created_at', { ascending: false })
        .limit(5),
      db
        .from('payments')
        .select('amount, status')
        .eq('member_profile_id', profile.id),
      hasAnySubCommittee(supabase, profile.id, profile.role_type),
      db
        .from('musabaqa_judge_assignments')
        .select('id', { count: 'exact', head: true })
        .eq('judge_profile_id', profile.id),
      db
        .from('member_interviews')
        .select('id', { count: 'exact', head: true })
        .contains('panel_member_ids', [profile.id]),
    ]);

  if (profile.role_type !== 'super_admin' && (!tenures || tenures.length === 0)) {
    redirect('/member');
  }

  const now = new Date();
  const expiringTenures = (tenures ?? []).filter((t) => {
    const diffDays = (new Date(t.end_date).getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
    return diffDays <= 60;
  });

  const isPresident = (tenures ?? []).some(
    (t) => (t.roles_and_offices as { slug?: string } | null)?.slug === 'president'
  );

  const summary = (summaryRows?.[0] as { total_income?: number; total_spent?: number; current_balance?: number } | undefined) ?? {
    total_income: 0,
    total_spent: 0,
    current_balance: 0,
  };

  const totalCharged = (invoices ?? [])
    .filter((i) => !['waived', 'reversed'].includes(i.status))
    .reduce((acc, i) => acc + Number(i.net_amount ?? i.amount), 0);
  const totalPaid = (payments ?? [])
    .filter((p) => p.status === 'recorded')
    .reduce((acc, p) => acc + Number(p.amount), 0);
  const ownBalance = Math.max(totalCharged - totalPaid, 0);

  return (
    <PortalShell
      title="Executive Portal"
      roleBadge={profile.membership_no ? `Executive · ${profile.membership_no}` : 'Executive'}
      userName={profile.full_name}
      menuItems={getExecutivePortalMenu(hasSubCommittee, (judgeCount ?? 0) > 0, (panelCount ?? 0) > 0)}
    >
      <div className="space-y-6">
        {expiringTenures.length > 0 && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-bold">Tenure Expiry Notice</p>
              <p className="text-xs mt-0.5">
                Your current executive tenure ends on {expiringTenures[0].end_date}. Please prepare handover notes.
              </p>
            </div>
          </div>
        )}

        {/* Combined Active Offices & Duties */}
        {(tenures ?? []).length > 0 && (
          <div className="rounded-2xl border border-emerald-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                {(tenures ?? []).length > 1
                  ? `Combined Executive Offices (${(tenures ?? []).length})`
                  : (tenures?.[0]?.roles_and_offices as { name_en?: string } | null)?.name_en ?? 'Executive Office'}
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {(tenures ?? []).map((t) => {
                  const office = t.roles_and_offices as { name_en?: string } | null;
                  return (
                    <span
                      key={t.id}
                      className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-[var(--brand-green)] border border-emerald-200"
                    >
                      {office?.name_en ?? 'Office'} · Term {t.term_number} ({t.appointment})
                    </span>
                  );
                })}
              </div>
            </div>
            <div className="space-y-3">
              {(tenures ?? []).map((t) => {
                const office = t.roles_and_offices as { name_en?: string; duties_en?: string } | null;
                return (
                  <div key={t.id} className="rounded-xl bg-slate-50 p-3 text-xs space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">{office?.name_en ?? 'Executive Office'}</span>
                      <span className="text-[11px] text-slate-500">
                        Tenure: {t.start_date} to {t.end_date}
                      </span>
                    </div>
                    {office?.duties_en && <p className="text-slate-600">{office.duties_en}</p>}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Committee Financial Summary & Personal Contributions */}
        <section className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-xs text-slate-500">Committee Income</p>
              <p className="mt-1 text-xl font-bold text-[var(--brand-green)]">
                ₦{Number(summary.total_income ?? 0).toLocaleString()}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-xs text-slate-500">Committee Spent</p>
              <p className="mt-1 text-xl font-bold text-[var(--brand-red)]">
                ₦{Number(summary.total_spent ?? 0).toLocaleString()}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-xs text-slate-500">Committee Balance</p>
              <p className="mt-1 text-xl font-bold text-[var(--brand-navy)]">
                ₦{Number(summary.current_balance ?? 0).toLocaleString()}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-[11px] font-semibold uppercase text-slate-500">Total Contribution Amount</p>
                <p className="mt-1 text-lg font-bold text-slate-900">₦{totalCharged.toLocaleString()}</p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
                <p className="text-[11px] font-semibold uppercase text-slate-500">Total Contributed Amount</p>
                <p className="mt-1 text-lg font-bold text-[var(--brand-green)]">₦{totalPaid.toLocaleString()}</p>
              </div>
              <div className="rounded-xl border border-red-200 bg-red-50/40 p-3">
                <p className="text-[11px] font-semibold uppercase text-slate-500">Balance to Contribute</p>
                <p className="mt-1 text-lg font-bold text-[var(--brand-red)]">₦{ownBalance.toLocaleString()}</p>
              </div>
            </div>
            <BankAccountCard compact />
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Tasks */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2 text-[var(--brand-green)]">
              <ClipboardList className="h-5 w-5" />
              <h2 className="text-base font-bold text-slate-900">Assigned Tasks &amp; Deadlines</h2>
            </div>
            <div className="mt-4 space-y-3">
              {(tasks ?? []).map((task) => (
                <div key={task.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-bold text-slate-900">{task.title}</p>
                    <span className="rounded bg-white px-2 py-0.5 font-semibold capitalize text-slate-700 border border-slate-200">
                      {task.status.replace('_', ' ')}
                    </span>
                  </div>
                  {task.description && <p className="mt-1 text-slate-600">{task.description}</p>}
                  <p className="mt-1 text-slate-500">
                    Cadence: {task.cadence} {task.due_date ? `· Due: ${task.due_date}` : ''}
                  </p>
                  {task.status !== 'completed' && (
                    <div className="mt-2 flex gap-2">
                      <form action={updateTaskStatusAction}>
                        <input type="hidden" name="task_id" value={task.id} />
                        <input type="hidden" name="status" value="in_progress" />
                        <button type="submit" className="rounded bg-amber-50 px-2 py-1 font-semibold text-amber-800">
                          In Progress
                        </button>
                      </form>
                      <form action={updateTaskStatusAction}>
                        <input type="hidden" name="task_id" value={task.id} />
                        <input type="hidden" name="status" value="completed" />
                        <button type="submit" className="rounded bg-emerald-50 px-2 py-1 font-semibold text-emerald-800">
                          Mark Completed
                        </button>
                      </form>
                    </div>
                  )}
                </div>
              ))}
              {(tasks ?? []).length === 0 && (
                <p className="text-xs text-slate-500">No tasks assigned yet.</p>
              )}
            </div>
          </section>

          {/* Report Form & History */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
            <div className="flex items-center gap-2 text-[var(--brand-green)]">
              <FileText className="h-5 w-5" />
              <h2 className="text-base font-bold text-slate-900">Executive Report Form</h2>
            </div>

            {(tenures ?? []).length > 0 && (
              <form action={saveExecutiveReportAction} className="space-y-3">
                <select name="office_id" required className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  {(tenures ?? []).map((t) => {
                    const office = t.roles_and_offices as { id: string; name_en: string } | null;
                    return (
                      <option key={t.id} value={office?.id ?? ''}>
                        {office?.name_en}
                      </option>
                    );
                  })}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    name="title"
                    required
                    placeholder="Report Title"
                    className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    name="period"
                    required
                    placeholder="Period (e.g. Q4 2026)"
                    className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <textarea
                  name="content"
                  required
                  rows={4}
                  placeholder="Write report details..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                {isPresident && (
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                    <input type="checkbox" name="is_annual_report" />
                    <span>Annual Report (shared with all members after Admin approval)</span>
                  </label>
                )}
                <div className="flex gap-2">
                  <button
                    type="submit"
                    name="action_type"
                    value="draft"
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
                  >
                    Save as Draft
                  </button>
                  <button
                    type="submit"
                    name="action_type"
                    value="submit"
                    className="rounded-xl bg-[var(--brand-green)] px-4 py-2 text-xs font-semibold text-white"
                  >
                    Submit Report
                  </button>
                </div>
              </form>
            )}

            <div className="border-t border-slate-100 pt-4 space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">My Reports</h3>
              {(reports ?? []).map((r) => (
                <div key={r.id} className="flex items-center justify-between text-xs border-b border-slate-50 pb-2">
                  <div>
                    <p className="font-semibold text-slate-800">{r.title}</p>
                    <p className="text-slate-500">{r.period}</p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold capitalize text-slate-700">
                    {r.status}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </PortalShell>
  );
}

export default function ExecutiveDashboardPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <ExecutiveContent />
    </Suspense>
  );
}
