import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { PortalShell } from '@/components/PortalShell';
import { BankAccountCard } from '@/components/BankAccountCard';

async function MemberAccountsContent() {
  if (!isSupabaseConfigured()) redirect('/login');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, full_name, membership_no')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!profile) redirect('/login');

  const [{ data: summaryRows }, { data: invoices }, { data: payments }, { data: paystackSetting }] =
    await Promise.all([
      supabase.rpc('get_committee_financial_summary'),
      supabase
        .from('invoices_and_charges')
        .select('*')
        .eq('member_profile_id', profile.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('payments')
        .select('*')
        .eq('member_profile_id', profile.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('system_settings')
        .select('value')
        .eq('key', 'paystack_enabled')
        .maybeSingle(),
    ]);

  const summary = (summaryRows?.[0] as { total_income?: number; total_spent?: number; current_balance?: number } | undefined) ?? {
    total_income: 0,
    total_spent: 0,
    current_balance: 0,
  };

  const visiblePayments = (payments ?? []).filter(
    (p) => !(p.status === 'reversed' && p.is_archived_by_admin)
  );

  const totalCharged = (invoices ?? [])
    .filter((i) => !['waived', 'reversed'].includes(i.status))
    .reduce((acc, i) => acc + Number(i.net_amount ?? i.amount), 0);
  const totalPaid = visiblePayments
    .filter((p) => p.status === 'recorded')
    .reduce((acc, p) => acc + Number(p.amount), 0);
  const ownBalance = Math.max(totalCharged - totalPaid, 0);
  const paystackOn = Boolean((paystackSetting?.value as { enabled?: boolean } | null)?.enabled);

  return (
    <PortalShell
      title="My Accounts & Committee Summary"
      roleBadge={profile.membership_no ?? 'Member'}
      userName={profile.full_name}
    >
      <div className="mb-4">
        <Link href="/member" className="text-xs font-semibold text-[var(--brand-green)] hover:underline">
          ← Back to Member Portal
        </Link>
      </div>

      <div className="space-y-6">
        {/* Committee-Wide Financial Summary (Visible to all members) */}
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

        {/* Member's Own Contribution Totals & Invoices */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              My Project Contributions, Dues &amp; Fines
            </h2>
            <p className="text-xs text-slate-500">Only your personal financial records are visible here.</p>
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

          <BankAccountCard />

          {paystackOn && ownBalance > 0 && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 flex items-center justify-between">
              <span>Paystack online payment is enabled for your account.</span>
              <span className="rounded-lg bg-[var(--brand-green)] px-3 py-1.5 font-semibold text-white">
                Pay ₦{ownBalance.toLocaleString()} Online
              </span>
            </div>
          )}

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
        </section>

        {/* Payment Receipts */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">My Payment Receipts</h2>
          <div className="mt-3 space-y-2 text-xs">
            {(payments ?? []).map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between border-b border-slate-100 pb-2">
                <div>
                  <p className="font-semibold text-slate-900">
                    Receipt #{p.receipt_no} — ₦{Number(p.amount).toLocaleString()}
                  </p>
                  <p className="text-slate-500">
                    Method: {p.method.replace('_', ' ')} · Ref: {p.reference}
                  </p>
                </div>
                <span className="capitalize font-semibold text-[var(--brand-green)]">{p.status}</span>
              </div>
            ))}
            {(payments ?? []).length === 0 && (
              <p className="text-xs text-slate-500">No payments recorded yet.</p>
            )}
          </div>
        </section>
      </div>
    </PortalShell>
  );
}

export default function MemberAccountsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <MemberAccountsContent />
    </Suspense>
  );
}
