-- Phase 22: School Registration Reference, Payment Verification & Strict Approved-Only RLS

ALTER TABLE public.schools
  ADD COLUMN IF NOT EXISTS registration_ref TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS payment_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS payment_verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS payment_verified_at TIMESTAMPTZ;

DROP POLICY IF EXISTS "School views own record" ON public.schools;
CREATE POLICY "Approved school views own record"
  ON public.schools FOR SELECT
  USING (
    (user_id = auth.uid() AND status = 'approved')
    OR public.is_super_admin()
    OR public.is_finance_officer()
    OR public.is_auditor()
  );
