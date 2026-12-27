import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { PortalShell } from '@/components/PortalShell';
import { BankAccountCard } from '@/components/BankAccountCard';
import {
  chargeMonthlyDuesAction,
  chargeProjectContributionAction,
  chargePenaltyOrOtherFeeAction,
  updateFeeChargeAction,
  removeFeeChargeAction,
  verifySchoolPaymentAction,
  recordPaymentAction,
  reversePaymentAction,
  updatePaymentAction,
  removePaymentAction,
  recordExpenseAction,
  approveExpenseAction,
  addAuditNoteAction,
  togglePaystackAction,
} from './actions';

async function AdminAccountsContent() {
  if (!isSupabaseConfigured()) redirect('/login');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, full_name, role_type')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!profile) redirect('/login');

  const db = createAdminClient() ?? supabase;
  const [
    { data: summaryRows },
    { data: members },
    { data: programs },
    { data: charges },
    { data: unpaidCharges },
    { data: payments },
    { data: expenses },
    { data: notes },
    { data: paystackSetting },
  ] = await Promise.all([
    db.rpc('get_committee_financial_summary'),
    db.from('profiles').select('id, full_name, membership_no').eq('status', 'active').neq('role_type', 'school').order('full_name'),
    db.from('programs').select('id, title_en, program_type').order('created_at', { ascending: false }),
    db
      .from('invoices_and_charges')
      .select('id, member_profile_id, charge_type, description, amount, due_date, status')
      .neq('status', 'reversed')
      .order('created_at', { ascending: false })
      .limit(100),
    db
      .from('invoices_and_charges')
      .select('id, member_profile_id, description, amount')
      .in('status', ['unpaid', 'partial'])
      .order('created_at', { ascending: false })
      .limit(100),
    db.from('payments').select('*').order('created_at', { ascending: false }).limit(30),
    db.from('expenses').select('*').order('created_at', { ascending: false }).limit(20),
    db.from('audit_notes').select('*').order('created_at', { ascending: false }).limit(10),
    db.from('system_settings').select('value').eq('key', 'paystack_enabled').maybeSingle(),
  ]);

  const memberNameById = new Map((members ?? []).map((m) => [m.id, m.full_name]));

  const summary = (summaryRows?.[0] as { total_income?: number; total_spent?: number; current_balance?: number } | undefined) ?? {
    total_income: 0,
    total_spent: 0,
    current_balance: 0,
  };
  const paystackOn = Boolean((paystackSetting?.value as { enabled?: boolean } | null)?.enabled);

  return (
    <PortalShell title="Accounts, Fees & Audit" roleBadge="Finance / Admin" userName={profile.full_name}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link href="/admin" className="text-xs font-semibold text-[var(--brand-green)] hover:underline">
          ← Back to Admin Dashboard
        </Link>
        <div className="flex gap-2">
          <a
            href="/api/accounts/export"
            className="rounded-lg bg-[var(--brand-navy)] px-3 py-1.5 text-xs font-semibold text-white"
          >
            Export Excel (.xlsx)
          </a>
        </div>
      </div>

      {/* Summary */}
      <div className="mb-6 space-y-4">
        <BankAccountCard />
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs text-slate-500">Total Income</p>
            <p className="mt-1 text-xl font-bold text-[var(--brand-green)]">₦{Number(summary.total_income ?? 0).toLocaleString()}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs text-slate-500">Total Approved Expenses</p>
            <p className="mt-1 text-xl font-bold text-[var(--brand-red)]">₦{Number(summary.total_spent ?? 0).toLocaleString()}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs text-slate-500">Current Balance</p>
            <p className="mt-1 text-xl font-bold text-slate-900">₦{Number(summary.current_balance ?? 0).toLocaleString()}</p>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Monthly Dues, Unified Project/Program Contribution Fee, Penalties & Fee List */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">Charge Monthly Dues (₦500)</h2>
            <form action={chargeMonthlyDuesAction} className="mt-3 grid grid-cols-3 gap-2">
              <input name="billing_period" required placeholder="YYYY-MM" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <input name="due_date" type="date" required className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <button type="submit" className="rounded-xl bg-[var(--brand-green)] px-3 py-2 text-xs font-semibold text-white">
                Charge All
              </button>
            </form>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <h2 className="text-base font-bold text-slate-900">Add Member Project / Program Contribution Fee</h2>
            <form action={chargeProjectContributionAction} className="mt-3 space-y-2.5">
              <div className="grid grid-cols-2 gap-2 text-xs">
                <select name="fee_kind" className="rounded-xl border border-slate-300 px-2.5 py-2">
                  <option value="project_contribution">Project Contribution Fee</option>
                  <option value="program_fee">Program Contribution Fee</option>
                </select>
                <div className="flex items-center gap-3 text-slate-700">
                  <label className="flex items-center gap-1 font-semibold">
                    <input type="radio" name="project_scope" value="all_projects" defaultChecked />
                    All
                  </label>
                  <label className="flex items-center gap-1 font-semibold">
                    <input type="radio" name="project_scope" value="selected" />
                    Selected
                  </label>
                </div>
              </div>
              <div className="max-h-24 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2 space-y-1 text-xs">
                {(programs ?? []).map((pr) => (
                  <label key={pr.id} className="flex items-center gap-2">
                    <input type="checkbox" name="program_ids" value={pr.id} />
                    <span>{pr.title_en} ({pr.program_type})</span>
                  </label>
                ))}
                {(programs ?? []).length === 0 && <p className="text-slate-400">No projects/programs added yet.</p>}
              </div>

              <div className="flex gap-4 text-xs text-slate-700">
                <label className="flex items-center gap-1 font-semibold">
                  <input type="radio" name="member_scope" value="all" defaultChecked />
                  All Active Members
                </label>
                <label className="flex items-center gap-1 font-semibold">
                  <input type="radio" name="member_scope" value="selected" />
                  Select Multiple Members
                </label>
              </div>
              <div className="max-h-24 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2 space-y-1 text-xs">
                {(members ?? []).map((m) => (
                  <label key={m.id} className="flex items-center gap-2">
                    <input type="checkbox" name="member_ids" value={m.id} />
                    <span>{m.full_name} ({m.membership_no ?? '—'})</span>
                  </label>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input name="amount" type="number" min={1} required placeholder="Fee Amount (₦)" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <input name="due_date" type="date" className="rounded-xl border border-slate-300 px-2 py-2 text-xs" />
              </div>
              <button type="submit" className="rounded-xl bg-[var(--brand-navy)] px-4 py-2 text-xs font-semibold text-white">
                Add Contribution Fee
              </button>
            </form>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <h2 className="text-base font-bold text-slate-900">Penalties &amp; Other Specified Fee</h2>
            <form action={chargePenaltyOrOtherFeeAction} className="mt-3 space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <select name="charge_type" className="rounded-xl border border-slate-300 px-3 py-2 text-xs">
                  <option value="other_fee">Other Specified Fee</option>
                  <option value="fine">Penalty / Fine</option>
                </select>
                <input name="title" required placeholder="Specify Fee or Penalty Name *" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
              </div>
              <div className="flex gap-4 text-xs text-slate-700">
                <label className="flex items-center gap-1 font-semibold">
                  <input type="radio" name="member_scope" value="all" defaultChecked />
                  All Active Members
                </label>
                <label className="flex items-center gap-1 font-semibold">
                  <input type="radio" name="member_scope" value="selected" />
                  Select Multiple Members
                </label>
              </div>
              <div className="max-h-24 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2 space-y-1 text-xs">
                {(members ?? []).map((m) => (
                  <label key={m.id} className="flex items-center gap-2">
                    <input type="checkbox" name="member_ids" value={m.id} />
                    <span>{m.full_name}</span>
                  </label>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input name="amount" type="number" min={1} required placeholder="Amount (₦)" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <input name="due_date" type="date" className="rounded-xl border border-slate-300 px-2 py-2 text-xs" />
              </div>
              <button type="submit" className="rounded-xl bg-slate-800 px-4 py-2 text-xs font-semibold text-white">
                Add Penalty / Other Fee
              </button>
            </form>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <h3 className="text-sm font-bold text-slate-900">Fee List (Projects, Programs, Penalties &amp; Other Fees — Edit / Remove)</h3>
            <div className="mt-2 max-h-64 overflow-y-auto space-y-2 text-xs">
              {(charges ?? []).map((c) => {
                const memName = c.member_profile_id ? memberNameById.get(c.member_profile_id) : undefined;
                return (
                  <div key={c.id} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-600">
                        {memName ?? 'Member'} · {c.charge_type.replace('_', ' ')}
                      </span>
                      <form action={removeFeeChargeAction}>
                        <input type="hidden" name="charge_id" value={c.id} />
                        <button type="submit" className="rounded bg-red-50 px-2 py-0.5 font-semibold text-red-700 hover:bg-red-100">
                          Remove
                        </button>
                      </form>
                    </div>
                    <form action={updateFeeChargeAction} className="flex flex-wrap items-center gap-1.5">
                      <input type="hidden" name="charge_id" value={c.id} />
                      <input name="description" required defaultValue={c.description} className="flex-1 min-w-[140px] rounded border border-slate-300 bg-white px-2 py-0.5 font-semibold" />
                      <input name="amount" type="number" min={0} required defaultValue={c.amount} className="w-20 rounded border border-slate-300 bg-white px-2 py-0.5" />
                      <select name="status" defaultValue={c.status} className="rounded border border-slate-300 bg-white px-1.5 py-0.5">
                        <option value="unpaid">Unpaid</option>
                        <option value="partial">Partial</option>
                        <option value="paid">Paid</option>
                        <option value="waived">Waived</option>
                      </select>
                      <button type="submit" className="rounded bg-slate-800 px-2.5 py-0.5 font-semibold text-white">
                        Save
                      </button>
                    </form>
                  </div>
                );
              })}
              {(charges ?? []).length === 0 && <p className="text-slate-500">No fees charged yet.</p>}
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4 flex items-center justify-between">
            <div>
              <p className="text-sm font-bold text-slate-900">Paystack Online Payment</p>
              <p className="text-xs text-slate-500">Status: {paystackOn ? 'Enabled' : 'Disabled'}</p>
            </div>
            <form action={togglePaystackAction}>
              <input type="hidden" name="enabled" value={paystackOn ? 'false' : 'true'} />
              <button type="submit" className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold">
                {paystackOn ? 'Disable Paystack' : 'Enable Paystack'}
              </button>
            </form>
          </div>
        </section>

        {/* Record Cash / Bank Transfer Payment & Clean Selected Fee List */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">Record Cash / Bank Transfer Payment &amp; Clean Fee</h2>
            <form action={recordPaymentAction} className="mt-3 space-y-2.5">
              <select name="member_profile_id" required className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="">Select Member...</option>
                {(members ?? []).map((m) => (
                  <option key={m.id} value={m.id}>{m.full_name} ({m.membership_no ?? '—'})</option>
                ))}
              </select>
              <div>
                <p className="text-xs font-semibold text-slate-700 mb-1">Select Fee(s) to Clean / Mark Paid (optional):</p>
                <div className="max-h-28 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2 space-y-1 text-xs">
                  {(unpaidCharges ?? []).map((uc) => {
                    const mName = uc.member_profile_id ? memberNameById.get(uc.member_profile_id) : undefined;
                    return (
                      <label key={uc.id} className="flex items-center gap-2">
                        <input type="checkbox" name="invoice_ids" value={uc.id} />
                        <span>{mName ?? 'Member'} — {uc.description} (₦{Number(uc.amount).toLocaleString()})</span>
                      </label>
                    );
                  })}
                  {(unpaidCharges ?? []).length === 0 && <p className="text-slate-400">No unpaid fees.</p>}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input name="amount" type="number" min={1} required placeholder="Amount (₦)" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <select name="method" className="rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  <option value="cash">Cash</option>
                  <option value="bank_transfer">Bank Transfer</option>
                </select>
                <input name="reference" required placeholder="Reference / Slip" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <button type="submit" className="rounded-xl bg-[var(--brand-green)] px-4 py-2 text-xs font-semibold text-white">
                Record Payment &amp; Clean Selected Fee(s)
              </button>
            </form>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <h2 className="text-base font-bold text-slate-900">Expenses (Maker-Checker Approval)</h2>
            <form action={recordExpenseAction} className="mt-3 space-y-2.5">
              <input name="title" required placeholder="Expense Title" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <input name="purpose" required placeholder="Purpose" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <div className="grid grid-cols-2 gap-2">
                <input name="amount" type="number" min={1} required placeholder="Amount (₦)" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <input name="receipt_url" required placeholder="Receipt URL" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <button type="submit" className="rounded-xl bg-[var(--brand-navy)] px-4 py-2 text-xs font-semibold text-white">
                Submit Expense for Approval
              </button>
            </form>
            <div className="mt-3 space-y-2 text-xs">
              {(expenses ?? []).map((e) => (
                <div key={e.id} className="flex items-center justify-between gap-2 border-b border-slate-50 pb-2">
                  <div>
                    <p className="font-semibold text-slate-900">{e.title} — ₦{Number(e.amount).toLocaleString()}</p>
                    <p className="text-slate-500">{e.purpose} · {e.status}</p>
                  </div>
                  {e.status === 'pending_approval' && e.recorded_by !== profile.id && (
                    <form action={approveExpenseAction}>
                      <input type="hidden" name="expense_id" value={e.id} />
                      <input type="hidden" name="decision" value="approved" />
                      <button type="submit" className="rounded bg-[var(--brand-green)] px-2.5 py-1 font-semibold text-white">
                        Approve
                      </button>
                    </form>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Recent Payments & Auditor Notes */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5 lg:col-span-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">Recent Payments (Immutable Ledger)</h2>
            <div className="mt-3 space-y-2 text-xs">
              {(payments ?? []).map((p) => {
                const payerName = p.member_profile_id ? memberNameById.get(p.member_profile_id) : undefined;
                return (
                  <div key={p.id} className="rounded-lg border border-slate-100 bg-slate-50 p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">
                        {payerName ?? 'Member / School'} · #{p.receipt_no}
                      </span>
                      <div className="flex items-center gap-2">
                        <span>₦{Number(p.amount).toLocaleString()} ({p.status.replace('_', ' ')})</span>
                        <form action={removePaymentAction}>
                          <input type="hidden" name="payment_id" value={p.id} />
                          <button type="submit" className="rounded bg-red-50 px-2 py-0.5 font-semibold text-red-700 hover:bg-red-100">
                            Remove
                          </button>
                        </form>
                      </div>
                    </div>
                    <form action={updatePaymentAction} className="flex flex-wrap items-center gap-1.5">
                      <input type="hidden" name="payment_id" value={p.id} />
                      <input name="amount" type="number" min={1} defaultValue={p.amount} className="w-24 rounded border border-slate-300 bg-white px-2 py-0.5" />
                      <select name="method" defaultValue={p.method} className="rounded border border-slate-300 bg-white px-2 py-0.5">
                        <option value="cash">Cash</option>
                        <option value="bank_transfer">Bank Transfer</option>
                        <option value="paystack">Paystack</option>
                      </select>
                      <input name="reference" defaultValue={p.reference} className="flex-1 min-w-[120px] rounded border border-slate-300 bg-white px-2 py-0.5" />
                      <button type="submit" className="rounded bg-slate-800 px-2.5 py-0.5 font-semibold text-white">
                        Edit / Save
                      </button>
                    </form>
                    {p.receipt_url && (
                      <a href={p.receipt_url} target="_blank" rel="noreferrer" className="inline-block text-[11px] font-semibold text-[var(--brand-green)] underline">
                        View Uploaded Receipt
                      </a>
                    )}
                    {p.status === 'pending_verification' && (
                      <form action={verifySchoolPaymentAction}>
                        <input type="hidden" name="payment_id" value={p.id} />
                        <button type="submit" className="rounded bg-[var(--brand-green)] px-2 py-0.5 font-semibold text-white">
                          Verify &amp; Record Payment
                        </button>
                      </form>
                    )}
                    {p.status === 'recorded' && (
                      <form action={reversePaymentAction} className="flex gap-1.5">
                        <input type="hidden" name="payment_id" value={p.id} />
                        <input name="reversal_reason" required placeholder="Reason to reverse..." className="flex-1 rounded border border-slate-300 bg-white px-2 py-0.5" />
                        <button type="submit" className="rounded bg-[var(--brand-red)] px-2 py-0.5 font-semibold text-white">
                          Reverse
                        </button>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <h3 className="text-sm font-bold text-slate-900">Auditor Notes</h3>
            <form action={addAuditNoteAction} className="mt-2 flex gap-2">
              <input name="note" required placeholder="Add audit observation..." className="flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs" />
              <select name="severity" className="rounded-xl border border-slate-300 px-2 py-1.5 text-xs">
                <option value="info">Info</option>
                <option value="warning">Warning</option>
                <option value="critical">Critical</option>
              </select>
              <button type="submit" className="rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white">
                Add Note
              </button>
            </form>
            <div className="mt-2 space-y-1 text-xs text-slate-600">
              {(notes ?? []).map((n) => (
                <p key={n.id}>• [{n.severity.toUpperCase()}] {n.note}</p>
              ))}
            </div>
          </div>
        </section>
      </div>
    </PortalShell>
  );
}

export default function AdminAccountsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <AdminAccountsContent />
    </Suspense>
  );
}
