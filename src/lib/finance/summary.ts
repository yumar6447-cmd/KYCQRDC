import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

export interface CommitteeFinancialSummary {
  external_contribution_total: number;
  internal_contribution_total: number;
  school_contribution_total: number;
  total_income: number;
  total_spent: number;
  pending_expenses: number;
  current_balance: number;
}

export async function getCommitteeFinancialSummary(): Promise<CommitteeFinancialSummary> {
  const empty: CommitteeFinancialSummary = {
    external_contribution_total: 0,
    internal_contribution_total: 0,
    school_contribution_total: 0,
    total_income: 0,
    total_spent: 0,
    pending_expenses: 0,
    current_balance: 0,
  };

  if (!isSupabaseConfigured()) return empty;

  const supabase = await createClient();
  const db = createAdminClient() ?? supabase;

  const { data: rpcRows, error: rpcErr } = await db.rpc('get_committee_financial_summary');
  const row = rpcRows?.[0] as Partial<CommitteeFinancialSummary> | undefined;

  if (!rpcErr && row && row.external_contribution_total !== undefined) {
    return {
      external_contribution_total: Number(row.external_contribution_total ?? 0),
      internal_contribution_total: Number(row.internal_contribution_total ?? 0),
      school_contribution_total: Number(row.school_contribution_total ?? 0),
      total_income: Number(row.total_income ?? 0),
      total_spent: Number(row.total_spent ?? 0),
      pending_expenses: Number(row.pending_expenses ?? 0),
      current_balance: Number(row.current_balance ?? 0),
    };
  }

  // Fallback computation if migration 024 RPC columns are not yet deployed
  const [{ data: payments }, { data: expenses }] = await Promise.all([
    db.from('payments').select('amount, payer_type, status').eq('status', 'recorded'),
    db.from('expenses').select('amount, status').in('status', ['approved', 'pending_approval']),
  ]);

  let externalTotal = 0;
  let internalTotal = 0;
  let schoolTotal = 0;
  let totalIncome = 0;

  for (const p of payments ?? []) {
    const amt = Number(p.amount ?? 0);
    totalIncome += amt;
    if (p.payer_type === 'school') schoolTotal += amt;
    else if (p.payer_type === 'external') externalTotal += amt;
    else internalTotal += amt;
  }

  let approvedExpenses = 0;
  let pendingExpenses = 0;
  for (const e of expenses ?? []) {
    const amt = Number(e.amount ?? 0);
    if (e.status === 'approved') approvedExpenses += amt;
    else if (e.status === 'pending_approval') pendingExpenses += amt;
  }

  return {
    external_contribution_total: externalTotal,
    internal_contribution_total: internalTotal,
    school_contribution_total: schoolTotal,
    total_income: totalIncome,
    total_spent: approvedExpenses,
    pending_expenses: pendingExpenses,
    current_balance: totalIncome - approvedExpenses,
  };
}
