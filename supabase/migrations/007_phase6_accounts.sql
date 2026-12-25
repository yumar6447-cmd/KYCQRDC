-- Phase 6: Accounts, Dues, Fines, Payments, Expenses & Auditor Notes (Immutable Ledger)

-- 1. Invoices & Charges (dues, joining, ID card, school fees, program fees, fines)
CREATE TABLE IF NOT EXISTS public.invoices_and_charges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payer_type TEXT NOT NULL CHECK (payer_type IN ('member', 'school')),
  member_profile_id UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
  school_id UUID REFERENCES public.schools(id) ON DELETE RESTRICT,
  charge_type TEXT NOT NULL CHECK (
    charge_type IN ('joining', 'id_card', 'monthly_dues', 'school_reg', 'school_annual', 'program_fee', 'fine')
  ),
  description TEXT NOT NULL,
  billing_period TEXT,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
  discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  net_amount NUMERIC(12, 2) GENERATED ALWAYS AS (GREATEST(amount - discount_amount, 0)) STORED,
  due_date DATE,
  status TEXT NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid', 'partial', 'paid', 'waived', 'reversed')),
  reversal_reason TEXT,
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_monthly_dues_per_member
  ON public.invoices_and_charges (member_profile_id, charge_type, billing_period)
  WHERE charge_type = 'monthly_dues' AND status <> 'reversed';

-- 2. Payments (Append-only; cannot be deleted; mistakes reversed with reason)
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID REFERENCES public.invoices_and_charges(id) ON DELETE RESTRICT,
  payer_type TEXT NOT NULL CHECK (payer_type IN ('member', 'school')),
  member_profile_id UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
  school_id UUID REFERENCES public.schools(id) ON DELETE RESTRICT,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  method TEXT NOT NULL CHECK (method IN ('cash', 'bank_transfer', 'paystack')),
  reference TEXT NOT NULL,
  receiving_officer_id UUID REFERENCES public.profiles(id),
  receipt_no TEXT UNIQUE NOT NULL,
  status TEXT NOT NULL DEFAULT 'recorded' CHECK (status IN ('recorded', 'reversed')),
  reversal_reason TEXT,
  reversed_by UUID REFERENCES public.profiles(id),
  reversed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Expenses (Maker-Checker: approved_by <> recorded_by)
CREATE TABLE IF NOT EXISTS public.expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  purpose TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  receipt_url TEXT NOT NULL,
  recorded_by UUID NOT NULL REFERENCES public.profiles(id),
  approved_by UUID REFERENCES public.profiles(id),
  approved_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'pending_approval' CHECK (status IN ('pending_approval', 'approved', 'rejected', 'reversed')),
  reversal_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_expense_maker_checker CHECK (approved_by IS NULL OR approved_by <> recorded_by)
);

-- 4. Auditor Notes (Read-only Auditor observations)
CREATE TABLE IF NOT EXISTS public.audit_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auditor_id UUID NOT NULL REFERENCES public.profiles(id),
  target_type TEXT NOT NULL CHECK (target_type IN ('payment', 'expense', 'invoice', 'general')),
  target_id UUID,
  note TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'critical')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Block DELETE on financial tables
CREATE OR REPLACE FUNCTION public.prevent_financial_delete()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Financial records cannot be deleted. Use a reversal with a reason instead.';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_no_delete_invoices ON public.invoices_and_charges;
CREATE TRIGGER trg_no_delete_invoices BEFORE DELETE ON public.invoices_and_charges FOR EACH ROW EXECUTE FUNCTION public.prevent_financial_delete();

DROP TRIGGER IF EXISTS trg_no_delete_payments ON public.payments;
CREATE TRIGGER trg_no_delete_payments BEFORE DELETE ON public.payments FOR EACH ROW EXECUTE FUNCTION public.prevent_financial_delete();

DROP TRIGGER IF EXISTS trg_no_delete_expenses ON public.expenses;
CREATE TRIGGER trg_no_delete_expenses BEFORE DELETE ON public.expenses FOR EACH ROW EXECUTE FUNCTION public.prevent_financial_delete();

-- Committee Financial Summary Function (safe for all authenticated members)
CREATE OR REPLACE FUNCTION public.get_committee_financial_summary()
RETURNS TABLE (
  total_income NUMERIC,
  total_spent NUMERIC,
  current_balance NUMERIC
) AS $$
  WITH inc AS (
    SELECT COALESCE(SUM(amount), 0) AS val FROM public.payments WHERE status = 'recorded'
  ),
  exp AS (
    SELECT COALESCE(SUM(amount), 0) AS val FROM public.expenses WHERE status = 'approved'
  )
  SELECT inc.val AS total_income, exp.val AS total_spent, (inc.val - exp.val) AS current_balance
  FROM inc, exp;
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Automated Monthly Dues Generator
CREATE OR REPLACE FUNCTION public.charge_monthly_dues(p_period TEXT, p_due_date DATE)
RETURNS INTEGER AS $$
DECLARE
  dues_amount NUMERIC;
  inserted_count INTEGER := 0;
BEGIN
  SELECT COALESCE((value->>'amount')::NUMERIC, 500) INTO dues_amount
  FROM public.system_settings WHERE key = 'fee_monthly_dues';

  INSERT INTO public.invoices_and_charges (
    payer_type, member_profile_id, charge_type, description, billing_period, amount, due_date
  )
  SELECT
    'member',
    p.id,
    'monthly_dues',
    'Monthly Member Dues (' || p_period || ')',
    p_period,
    COALESCE(dues_amount, 500),
    p_due_date
  FROM public.profiles p
  WHERE p.status = 'active'
    AND p.role_type IN ('member', 'executive', 'super_admin')
  ON CONFLICT DO NOTHING;

  GET DIAGNOSTICS inserted_count = ROW_COUNT;
  RETURN inserted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Enable RLS
ALTER TABLE public.invoices_and_charges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_notes ENABLE ROW LEVEL SECURITY;

-- RLS: invoices_and_charges (Strict isolation: member sees ONLY own; school sees ONLY own)
CREATE POLICY "Member views own invoices"
  ON public.invoices_and_charges FOR SELECT
  USING (
    member_profile_id = public.current_profile_id()
    OR school_id = public.current_school_id()
    OR public.is_super_admin()
    OR public.is_finance_officer()
    OR public.is_auditor()
  );

CREATE POLICY "Finance and Admin manage invoices"
  ON public.invoices_and_charges FOR ALL
  USING (public.is_super_admin() OR public.is_finance_officer())
  WITH CHECK (public.is_super_admin() OR public.is_finance_officer());

-- RLS: payments
CREATE POLICY "Member or school views own payments"
  ON public.payments FOR SELECT
  USING (
    member_profile_id = public.current_profile_id()
    OR school_id = public.current_school_id()
    OR public.is_super_admin()
    OR public.is_finance_officer()
    OR public.is_auditor()
  );

CREATE POLICY "Finance and Admin record or reverse payments"
  ON public.payments FOR ALL
  USING (public.is_super_admin() OR public.is_finance_officer())
  WITH CHECK (public.is_super_admin() OR public.is_finance_officer());

-- RLS: expenses
CREATE POLICY "Finance, Auditor, and Admin view expenses"
  ON public.expenses FOR SELECT
  USING (public.is_super_admin() OR public.is_finance_officer() OR public.is_auditor());

CREATE POLICY "Finance and Admin record/approve expenses"
  ON public.expenses FOR ALL
  USING (public.is_super_admin() OR public.is_finance_officer())
  WITH CHECK (public.is_super_admin() OR public.is_finance_officer());

-- RLS: audit_notes
CREATE POLICY "Finance, Auditor, and Admin view audit notes"
  ON public.audit_notes FOR SELECT
  USING (public.is_super_admin() OR public.is_finance_officer() OR public.is_auditor());

CREATE POLICY "Auditor and Admin write audit notes"
  ON public.audit_notes FOR INSERT
  WITH CHECK (public.is_auditor() OR public.is_super_admin());
