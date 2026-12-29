import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { PortalShell } from '@/components/PortalShell';
import { BankAccountCard } from '@/components/BankAccountCard';

async function MemberContent() {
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
  if (profile.role_type === 'executive') redirect('/executive');

  const [{ data: summaryRows }, { data: invoices }, { data: payments }] = await Promise.all([
    supabase.rpc('get_committee_financial_summary'),
    supabase
      .from('invoices_and_charges')
      .select('id, description, amount, net_amount, due_date, status')
      .eq('member_profile_id', profile.id)
      .order('created_at', { ascending: false })
      .limit(5),
    supabase
      .from('payments')
      .select('amount, status')
      .eq('member_profile_id', profile.id),
  ]);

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
      title="Member Portal"
      roleBadge={profile.membership_no ?? 'Member'}
      userName={profile.full_name}
    >
      <div className="space-y-6">
        {/* Committee Financial Summary */}
        <section>
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
            Committee Financial Summary
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-xs text-slate-500">Total Committee Income</p>
              <p className="mt-1 text-xl font-bold text-[var(--brand-green)]">
                ₦{Number(summary.total_income ?? 0).toLocaleString()}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-xs text-slate-500">Total Committee Spent</p>
              <p className="mt-1 text-xl font-bold text-[var(--brand-red)]">
                ₦{Number(summary.total_spent ?? 0).toLocaleString()}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-xs text-slate-500">Current Committee Balance</p>
              <p className="mt-1 text-xl font-bold text-[var(--brand-navy)]">
                ₦{Number(summary.current_balance ?? 0).toLocaleString()}
              </p>
            </div>
          </div>
        </section>

        {/* My Dues, Project Contributions, Fines & Balance */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                My Contributions, Project Fees, Dues &amp; Fines
              </h2>
              <p className="text-xs text-slate-500">Your personal contributions, project fees, dues, and fines.</p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-[11px] font-semibold uppercase text-slate-500">Total Contribution Amount</p>
              <p className="mt-1 text-lg font-bold text-slate-900">₦{totalCharged.toLocaleString()}</p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5">
              <p className="text-[11px] font-semibold uppercase text-slate-500">Total Contributed Amount</p>
              <p className="mt-1 text-lg font-bold text-[var(--brand-green)]">₦{totalPaid.toLocaleString()}</p>
            </div>
            <div className="rounded-xl border border-red-200 bg-red-50/40 p-3.5">
              <p className="text-[11px] font-semibold uppercase text-slate-500">Balance to Contribute</p>
              <p className="mt-1 text-lg font-bold text-[var(--brand-red)]">₦{ownBalance.toLocaleString()}</p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Item</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2 pr-3">Deadline</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(invoices ?? []).map((inv) => (
                  <tr key={inv.id}>
                    <td className="py-2 pr-3 font-medium text-slate-900">{inv.description}</td>
                    <td className="py-2 pr-3">₦{Number(inv.net_amount ?? inv.amount).toLocaleString()}</td>
                    <td className="py-2 pr-3">{inv.due_date ?? '—'}</td>
                    <td className="py-2 capitalize">{inv.status}</td>
                  </tr>
                ))}
                {(invoices ?? []).length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-3 text-slate-500">No dues or fines recorded yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div>
            <Link href="/member/accounts" className="text-xs font-semibold text-[var(--brand-green)] hover:underline">
              View full account &amp; receipts →
            </Link>
          </div>
          <BankAccountCard />
        </section>

        {/* Navigation Cards */}
        <div className="grid gap-4 sm:grid-cols-2">
          <Link
            href="/member/profile"
            className="rounded-2xl border border-emerald-200 bg-white p-6 hover:border-[var(--brand-green)] transition-colors"
          >
            <h2 className="text-base font-bold text-[var(--brand-green)]">Profile →</h2>
            <p className="mt-1 text-sm text-slate-600">
              View and edit your picture, email, password, gender, blood group, date of birth, and phone.
            </p>
          </Link>
          <Link
            href="/member/reports"
            className="rounded-2xl border border-emerald-200 bg-white p-6 hover:border-[var(--brand-green)] transition-colors"
          >
            <h2 className="text-base font-bold text-[var(--brand-green)]">Annual Reports →</h2>
            <p className="mt-1 text-sm text-slate-600">
              Read annual committee reports approved and shared with members.
            </p>
          </Link>
          <Link
            href="/member/accounts"
            className="rounded-2xl border border-emerald-200 bg-white p-6 hover:border-[var(--brand-green)] transition-colors"
          >
            <h2 className="text-base font-bold text-[var(--brand-green)]">My Accounts &amp; Receipts →</h2>
            <p className="mt-1 text-sm text-slate-600">
              View all dues, fines, payment receipts, and balance history.
            </p>
          </Link>
          <Link
            href="/member/meetings"
            className="rounded-2xl border border-emerald-200 bg-white p-6 hover:border-[var(--brand-green)] transition-colors"
          >
            <h2 className="text-base font-bold text-[var(--brand-green)]">Meetings &amp; Online Rooms →</h2>
            <p className="mt-1 text-sm text-slate-600">
              View agendas, minutes, attendance, and join invited LiveKit meetings.
            </p>
          </Link>
          <Link
            href="/member/requests"
            className="rounded-2xl border border-emerald-200 bg-white p-6 hover:border-[var(--brand-green)] transition-colors"
          >
            <h2 className="text-base font-bold text-[var(--brand-green)]">Requests →</h2>
            <p className="mt-1 text-sm text-slate-600">
              Submit requests for committee approval and track status.
            </p>
          </Link>
          <Link
            href="/member/qa"
            className="rounded-2xl border border-emerald-200 bg-white p-6 hover:border-[var(--brand-green)] transition-colors"
          >
            <h2 className="text-base font-bold text-[var(--brand-green)]">Q&amp;A Board →</h2>
            <p className="mt-1 text-sm text-slate-600">
              Ask questions and participate in moderated committee discussions.
            </p>
          </Link>
          <Link
            href="/member/voting"
            className="rounded-2xl border border-emerald-200 bg-white p-6 hover:border-[var(--brand-green)] transition-colors"
          >
            <h2 className="text-base font-bold text-[var(--brand-green)]">Elections &amp; Amendments →</h2>
            <p className="mt-1 text-sm text-slate-600">
              Vote by secret ballot and propose Bye-Law amendments.
            </p>
          </Link>
          <Link
            href="/member/discipline"
            className="rounded-2xl border border-emerald-200 bg-white p-6 hover:border-[var(--brand-green)] transition-colors"
          >
            <h2 className="text-base font-bold text-[var(--brand-green)]">Discipline Record →</h2>
            <p className="mt-1 text-sm text-slate-600">
              View your record, submit appeals, or file a remorse statement.
            </p>
          </Link>
          <Link
            href="/member/sub-committees"
            className="rounded-2xl border border-emerald-200 bg-white p-6 hover:border-[var(--brand-green)] transition-colors"
          >
            <h2 className="text-base font-bold text-[var(--brand-green)]">Sub-Committees &amp; Reports →</h2>
            <p className="mt-1 text-sm text-slate-600">
              View committee sub-groups and submit sub-committee reports.
            </p>
          </Link>
        </div>
      </div>
    </PortalShell>
  );
}

export default function MemberDashboardPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <MemberContent />
    </Suspense>
  );
}
