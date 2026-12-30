'use client';

import { useState } from 'react';
import { FilterableMultiSelect } from '@/components/FilterableMultiSelect';
import { recordPaymentAction } from '@/app/admin/accounts/actions';

export function RecordPaymentForm({
  members,
  unpaidCharges,
}: {
  members: { id: string; full_name: string; membership_no: string | null }[];
  unpaidCharges: { id: string; label: string; meta: string }[];
}) {
  const [payerChoice, setPayerChoice] = useState('');
  const isNonMember = payerChoice === 'non_member';

  return (
    <form action={recordPaymentAction} className="mt-3 space-y-2.5">
      <select
        name="member_profile_id"
        required
        value={payerChoice}
        onChange={(e) => setPayerChoice(e.target.value)}
        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
      >
        <option value="">Select Member or Non-Member...</option>
        <option value="non_member">
          Non-Member — External Contribution (Donor Private)
        </option>
        {members.map((m) => (
          <option key={m.id} value={m.id}>
            {m.full_name} ({m.membership_no ?? '—'})
          </option>
        ))}
      </select>

      {isNonMember ? (
        <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 text-xs">
          <p className="font-bold text-slate-900">
            External Contribution (From Non-Member — Donor Private)
          </p>
          <input
            name="donor_name"
            placeholder="Contributor Name (optional — kept private unless consented)"
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          <input
            name="contribution_for"
            required
            placeholder="Contribution For? (e.g. Program/Project, Welfare, Event, Operations) *"
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          <label className="flex items-center gap-2 text-slate-700">
            <input type="checkbox" name="donor_consent" />
            <span>Donor consented to display name</span>
          </label>
        </div>
      ) : (
        <FilterableMultiSelect
          items={unpaidCharges}
          inputName="invoice_ids"
          label="Filter & Select Fee(s) to Clean / Mark Paid"
          placeholder="Filter unpaid fees..."
        />
      )}

      <div className="grid grid-cols-3 gap-2">
        <input
          name="amount"
          type="number"
          min={1}
          required
          placeholder="Amount (₦) *"
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />
        <select name="method" className="rounded-xl border border-slate-300 px-3 py-2 text-sm">
          <option value="cash">Cash</option>
          <option value="bank_transfer">Bank Transfer</option>
          <option value="paystack">Paystack</option>
        </select>
        <input
          name="reference"
          required
          placeholder="Reference / Receipt *"
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />
      </div>

      <button type="submit" className="rounded-xl bg-[var(--brand-green)] px-4 py-2 text-xs font-semibold text-white">
        {isNonMember ? 'Record External Contribution' : 'Record Payment & Clean Fee'}
      </button>
    </form>
  );
}
