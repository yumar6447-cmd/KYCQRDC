'use client';

import { useActionState, useMemo, useState } from 'react';
import { BarChart3, Search } from 'lucide-react';
import {
  recordExternalContributionAction,
  recordInternalContributionAction,
  reverseContributionAction,
  type ContributionActionState,
} from '@/app/admin/contributions/actions';

export interface ContributorOption {
  id: string;
  full_name: string;
  membership_no: string | null;
  role_type: string;
}

export interface UnpaidDueOption {
  id: string;
  member_profile_id: string;
  description: string;
  amount: number;
}

export interface ContributionRow {
  id: string;
  payer_type: string;
  contributor_name: string;
  amount: number;
  method: string;
  reference: string;
  receipt_no: string;
  receipt_url: string | null;
  contribution_purpose: string | null;
  contribution_purpose_other: string | null;
  contribution_mode: string | null;
  description: string | null;
  payment_date: string | null;
  created_at: string;
  status: string;
  reversal_reason: string | null;
  donor_consent: boolean;
}

const PURPOSES = ['Program or Project', 'Welfare', 'Event', 'Operations', 'Other'] as const;
const initialState: ContributionActionState = {};

export function AdminContributionsClient({
  contributors,
  unpaidDues,
  contributions,
}: {
  contributors: ContributorOption[];
  unpaidDues: UnpaidDueOption[];
  contributions: ContributionRow[];
}) {
  const [extState, extAction, extPending] = useActionState(recordExternalContributionAction, initialState);
  const [intState, intAction, intPending] = useActionState(recordInternalContributionAction, initialState);

  const [extPurpose, setExtPurpose] = useState('');
  const [extMode, setExtMode] = useState<'voluntary' | 'due_payment'>('voluntary');
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [intPurpose, setIntPurpose] = useState('');

  const [query, setQuery] = useState('');
  const [purposeFilter, setPurposeFilter] = useState('all');
  const [monthFilter, setMonthFilter] = useState('');

  const memberDues = useMemo(
    () => unpaidDues.filter((d) => !selectedMemberId || d.member_profile_id === selectedMemberId),
    [unpaidDues, selectedMemberId]
  );

  // Monthly Chart of Contributions by Purpose (verified only)
  const purposeTotals = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of PURPOSES) map.set(p, 0);

    for (const c of contributions) {
      if (c.status !== 'recorded') continue;
      const dateStr = (c.payment_date || c.created_at).slice(0, 7);
      if (monthFilter && dateStr !== monthFilter) continue;
      const key = c.contribution_purpose && PURPOSES.includes(c.contribution_purpose as typeof PURPOSES[number])
        ? c.contribution_purpose
        : 'Other';
      map.set(key, (map.get(key) ?? 0) + c.amount);
    }

    const entries = Array.from(map.entries()).map(([purpose, total]) => ({ purpose, total }));
    const max = Math.max(...entries.map((e) => e.total), 1);
    return { entries, max };
  }, [contributions, monthFilter]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return contributions.filter((c) => {
      if (purposeFilter !== 'all' && c.contribution_purpose !== purposeFilter) return false;
      const m = (c.payment_date || c.created_at).slice(0, 7);
      if (monthFilter && m !== monthFilter) return false;
      if (!q) return true;
      return (
        c.contributor_name.toLowerCase().includes(q) ||
        c.receipt_no.toLowerCase().includes(q) ||
        (c.description ?? '').toLowerCase().includes(q) ||
        (c.contribution_purpose ?? '').toLowerCase().includes(q)
      );
    });
  }, [contributions, query, purposeFilter, monthFilter]);

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Record Internal Contribution (Members & Executives) */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Record Internal Contribution (Member / Executive)</h2>
          {extState.success && (
            <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">{extState.success}</p>
          )}
          {extState.error && (
            <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">{extState.error}</p>
          )}
          <form action={extAction} className="space-y-3 text-xs">
            <select
              name="member_profile_id"
              required
              value={selectedMemberId}
              onChange={(e) => setSelectedMemberId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            >
              <option value="">Select Contributor (Member / Executive) *</option>
              {contributors.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.full_name} ({m.role_type}) {m.membership_no ? `· ${m.membership_no}` : ''}
                </option>
              ))}
            </select>

            <div className="grid gap-2 sm:grid-cols-2">
              <input name="amount" type="number" min={1} required placeholder="Amount (₦) *" className="rounded-xl border border-slate-300 px-3 py-2" />
              <input name="payment_date" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} className="rounded-xl border border-slate-300 px-3 py-2" />
              <select name="method" className="rounded-xl border border-slate-300 px-3 py-2">
                <option value="bank_transfer">Bank Transfer</option>
                <option value="cash">Cash</option>
                <option value="paystack">Paystack</option>
              </select>
              <input name="reference" placeholder="Payment Reference" className="rounded-xl border border-slate-300 px-3 py-2" />
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <select
                name="contribution_purpose"
                required
                value={extPurpose}
                onChange={(e) => setExtPurpose(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2"
              >
                <option value="">Select Purpose *</option>
                {PURPOSES.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>

              <select
                name="contribution_mode"
                value={extMode}
                onChange={(e) => setExtMode(e.target.value as 'voluntary' | 'due_payment')}
                className="rounded-xl border border-slate-300 px-3 py-2"
              >
                <option value="voluntary">Voluntary (Does not change dues balance)</option>
                <option value="due_payment">Apply to a Named Due</option>
              </select>
            </div>

            {extPurpose === 'Other' && (
              <input
                name="contribution_purpose_other"
                required
                placeholder="Please specify purpose *"
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            )}

            {extMode === 'due_payment' && (
              <select name="invoice_id" required className="w-full rounded-xl border border-slate-300 px-3 py-2">
                <option value="">Select Named Due...</option>
                {memberDues.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.description} — ₦{d.amount.toLocaleString()}
                  </option>
                ))}
              </select>
            )}

            <textarea name="description" rows={2} placeholder="Description..." className="w-full rounded-xl border border-slate-300 px-3 py-2" />

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Optional Receipt Upload (JPEG, PNG or PDF, max 2MB)</label>
              <input name="receipt_file" type="file" accept="image/jpeg,image/png,application/pdf" className="block w-full text-xs" />
            </div>

            <button
              type="submit"
              disabled={extPending}
              className="rounded-xl bg-[var(--brand-green)] px-5 py-2.5 font-semibold text-white disabled:opacity-50"
            >
              {extPending ? 'Recording...' : 'Record Internal Contribution'}
            </button>
          </form>
        </section>

        {/* Record External Contribution (Non-members, Donor Private by Default) */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Record External Contribution (Non-Member — Donor Private)</h2>
          {intState.success && (
            <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">{intState.success}</p>
          )}
          {intState.error && (
            <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">{intState.error}</p>
          )}
          <form action={intAction} className="space-y-3 text-xs">
            <div className="grid gap-2 sm:grid-cols-2">
              <input name="amount" type="number" min={1} required placeholder="Amount (₦) *" className="rounded-xl border border-slate-300 px-3 py-2" />
              <input name="payment_date" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} className="rounded-xl border border-slate-300 px-3 py-2" />
              <select name="method" className="rounded-xl border border-slate-300 px-3 py-2">
                <option value="bank_transfer">Bank Transfer</option>
                <option value="cash">Cash</option>
                <option value="paystack">Paystack</option>
              </select>
              <input name="reference" placeholder="Reference" className="rounded-xl border border-slate-300 px-3 py-2" />
            </div>

            <select
              name="contribution_purpose"
              required
              value={intPurpose}
              onChange={(e) => setIntPurpose(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            >
              <option value="">Select Purpose *</option>
              {PURPOSES.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>

            {intPurpose === 'Other' && (
              <input
                name="contribution_purpose_other"
                required
                placeholder="Please specify purpose *"
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            )}

            <input name="donor_name" placeholder="Donor Name (optional — kept private unless consented)" className="w-full rounded-xl border border-slate-300 px-3 py-2" />
            <label className="flex items-center gap-2 text-slate-700">
              <input type="checkbox" name="donor_consent" />
              <span>Donor consented to display name</span>
            </label>
            <textarea name="description" rows={2} placeholder="Description..." className="w-full rounded-xl border border-slate-300 px-3 py-2" />

            <button
              type="submit"
              disabled={intPending}
              className="rounded-xl bg-slate-900 px-5 py-2.5 font-semibold text-white disabled:opacity-50"
            >
              {intPending ? 'Recording...' : 'Record External Contribution'}
            </button>
          </form>
        </section>
      </div>

      {/* Monthly Chart of Contributions by Purpose */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-slate-900">
            <BarChart3 className="h-5 w-5 text-[var(--brand-green)]" />
            <h2 className="text-base font-bold">Monthly Chart of Contributions by Purpose</h2>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <input
              type="month"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5"
            />
            {monthFilter && (
              <button
                type="button"
                onClick={() => setMonthFilter('')}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 font-semibold text-slate-700"
              >
                All Months
              </button>
            )}
          </div>
        </div>

        <div className="space-y-3 text-xs">
          {purposeTotals.entries.map(({ purpose, total }) => {
            const pct = Math.round((total / purposeTotals.max) * 100);
            return (
              <div key={purpose} className="space-y-1">
                <div className="flex justify-between font-semibold text-slate-800">
                  <span>{purpose}</span>
                  <span>₦{total.toLocaleString()}</span>
                </div>
                <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--brand-green)] transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Contributions Ledger with Filters & Reversal */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900">Recorded Contributions ({filtered.length})</h2>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex flex-1 min-w-[180px] items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1.5">
            <Search className="h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search contributor, receipt, or description..."
              className="w-full outline-none"
            />
          </div>
          <select
            value={purposeFilter}
            onChange={(e) => setPurposeFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
          >
            <option value="all">All Purposes</option>
            {PURPOSES.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
          {(query || purposeFilter !== 'all' || monthFilter) && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setPurposeFilter('all');
                setMonthFilter('');
              }}
              className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-700"
            >
              Clear filters
            </button>
          )}
        </div>

        <div className="space-y-2 text-xs">
          {filtered.map((c) => (
            <div key={c.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-slate-900">
                    {c.contributor_name} · #{c.receipt_no} · ₦{c.amount.toLocaleString()}
                  </p>
                  <p className="text-slate-600">
                    {c.payer_type.toUpperCase()} · {c.contribution_purpose === 'Other' && c.contribution_purpose_other ? `Other: ${c.contribution_purpose_other}` : c.contribution_purpose} ·{' '}
                    {c.contribution_mode === 'voluntary' ? 'Voluntary' : 'Applied to Due'} ·{' '}
                    {c.payment_date || new Date(c.created_at).toLocaleDateString()}
                  </p>
                  {c.description && <p className="text-slate-500 mt-0.5">{c.description}</p>}
                  {c.receipt_url && (
                    <a href={c.receipt_url} target="_blank" rel="noreferrer" className="text-[var(--brand-green)] underline font-semibold">
                      View Receipt
                    </a>
                  )}
                </div>
                <span className={`rounded-full px-2.5 py-0.5 font-semibold capitalize ${
                  c.status === 'recorded' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'
                }`}>
                  {c.status}
                </span>
              </div>

              {c.status === 'recorded' ? (
                <form action={reverseContributionAction} className="flex flex-wrap gap-2 border-t border-slate-200 pt-2">
                  <input type="hidden" name="payment_id" value={c.id} />
                  <input name="reversal_reason" required placeholder="Reason for reversal (required)..." className="flex-1 min-w-[180px] rounded-lg border border-slate-300 bg-white px-2.5 py-1" />
                  <button type="submit" className="rounded-lg bg-red-600 px-3 py-1 font-semibold text-white">
                    Reverse Contribution
                  </button>
                </form>
              ) : (
                c.reversal_reason && (
                  <p className="text-red-700">Reversal Reason: {c.reversal_reason}</p>
                )
              )}
            </div>
          ))}
          {filtered.length === 0 && (
            <p className="text-slate-500">No contributions recorded yet.</p>
          )}
        </div>
      </section>
    </div>
  );
}
