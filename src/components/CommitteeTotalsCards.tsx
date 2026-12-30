import type { CommitteeFinancialSummary } from '@/lib/finance/summary';

export function CommitteeTotalsCards({ summary }: { summary: CommitteeFinancialSummary }) {
  return (
    <section className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">Internal Contribution Total</p>
          <p className="mt-1 text-xl font-bold text-[var(--brand-green)]">
            ₦{summary.internal_contribution_total.toLocaleString()}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">From members &amp; executives</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">External Contribution Total</p>
          <p className="mt-1 text-xl font-bold text-slate-900">
            ₦{summary.external_contribution_total.toLocaleString()}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">From non-members (donors private)</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">School Contribution Total</p>
          <p className="mt-1 text-xl font-bold text-[var(--brand-navy)]">
            ₦{summary.school_contribution_total.toLocaleString()}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">Verified school &amp; student fees</p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4">
          <p className="text-xs font-semibold text-slate-600">Total Income</p>
          <p className="mt-1 text-xl font-bold text-[var(--brand-green)]">
            ₦{summary.total_income.toLocaleString()}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">All verified payments</p>
        </div>

        <div className="rounded-2xl border border-red-200 bg-red-50/30 p-4">
          <p className="text-xs font-semibold text-slate-600">Approved Expenses</p>
          <p className="mt-1 text-xl font-bold text-[var(--brand-red)]">
            ₦{summary.total_spent.toLocaleString()}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Approved disbursements only</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-600">Current Balance</p>
          <p className="mt-1 text-xl font-bold text-[var(--brand-navy)]">
            ₦{summary.current_balance.toLocaleString()}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Total Income − Approved Expenses</p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4">
          <p className="text-xs font-semibold text-amber-900">Awaiting Approval</p>
          <p className="mt-1 text-xl font-bold text-amber-700">
            ₦{summary.pending_expenses.toLocaleString()}
          </p>
          <p className="mt-0.5 text-[11px] text-amber-700">Pending expenses (not subtracted)</p>
        </div>
      </div>
    </section>
  );
}
