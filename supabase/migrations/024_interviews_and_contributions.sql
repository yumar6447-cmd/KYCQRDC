-- Phase 24: New Member Interviews & Contribution Totals / External Contributions

-- 1. Member Applications: guardian_email & expanded interview statuses
ALTER TABLE public.member_applications
  ADD COLUMN IF NOT EXISTS guardian_email TEXT;

ALTER TABLE public.member_applications
  DROP CONSTRAINT IF EXISTS member_applications_status_check;

ALTER TABLE public.member_applications
  ADD CONSTRAINT member_applications_status_check
  CHECK (status IN ('pending', 'interview_scheduled', 'interview_completed', 'accepted', 'rejected'));

-- 2. Member Interviews
CREATE TABLE IF NOT EXISTS public.member_interviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES public.member_applications(id) ON DELETE CASCADE,
  scheduled_at TIMESTAMPTZ NOT NULL,
  venue_or_link TEXT NOT NULL,
  is_online BOOLEAN NOT NULL DEFAULT FALSE,
  what_to_bring TEXT,
  contact_person TEXT,
  contact_phone TEXT,
  panel_member_ids UUID[] NOT NULL DEFAULT '{}',
  applicant_token TEXT UNIQUE NOT NULL,
  applicant_response TEXT NOT NULL DEFAULT 'pending'
    CHECK (applicant_response IN ('pending', 'confirmed', 'reschedule_requested')),
  reschedule_reason TEXT,
  requested_time_note TEXT,
  status TEXT NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('scheduled', 'completed', 'cancelled')),
  outcome TEXT
    CHECK (outcome IN ('recommended', 'not_recommended', 'needs_follow_up')),
  outcome_notes TEXT,
  reminder_24h_sent_at TIMESTAMPTZ,
  reminder_day_sent_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Prevent two active interviews at the exact same time slot
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_interview_slot
  ON public.member_interviews (scheduled_at)
  WHERE status = 'scheduled';

DROP TRIGGER IF EXISTS trg_member_interviews_updated_at ON public.member_interviews;
CREATE TRIGGER trg_member_interviews_updated_at
  BEFORE UPDATE ON public.member_interviews
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.member_interviews ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super Admin and assigned panel view interviews"
  ON public.member_interviews FOR SELECT
  USING (
    public.is_super_admin()
    OR public.current_profile_id() = ANY(panel_member_ids)
  );

CREATE POLICY "Super Admin manages interviews"
  ON public.member_interviews FOR ALL
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- 3. Setting: Interview required before approval (on by default)
INSERT INTO public.system_settings (key, value, category, description, is_public)
VALUES (
  'interview_required_before_approval',
  '{"enabled": true}'::jsonb,
  'rules',
  'Require completed interview before Super Admin can approve a new member application',
  FALSE
)
ON CONFLICT (key) DO NOTHING;

-- 4. Contribution Types & Purpose Columns on Payments (Part 2 & Part 3)
ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS contribution_category TEXT DEFAULT 'dues'
    CHECK (contribution_category IN ('internal', 'external', 'school', 'dues')),
  ADD COLUMN IF NOT EXISTS contribution_mode TEXT DEFAULT 'due_payment'
    CHECK (contribution_mode IN ('voluntary', 'due_payment')),
  ADD COLUMN IF NOT EXISTS contribution_purpose TEXT,
  ADD COLUMN IF NOT EXISTS contribution_purpose_other TEXT,
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS payment_date DATE,
  ADD COLUMN IF NOT EXISTS donor_name TEXT,
  ADD COLUMN IF NOT EXISTS donor_consent BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.payments
  DROP CONSTRAINT IF EXISTS payments_payer_type_check;
ALTER TABLE public.payments
  ADD CONSTRAINT payments_payer_type_check
  CHECK (payer_type IN ('member', 'school', 'external', 'internal'));

DROP FUNCTION IF EXISTS public.get_committee_financial_summary();

CREATE OR REPLACE FUNCTION public.get_committee_financial_summary()
RETURNS TABLE (
  total_income NUMERIC,
  total_spent NUMERIC,
  current_balance NUMERIC,
  external_contribution_total NUMERIC,
  internal_contribution_total NUMERIC,
  school_contribution_total NUMERIC,
  pending_expenses NUMERIC
) AS $$
  WITH inc AS (
    SELECT
      COALESCE(SUM(amount), 0) AS total_income,
      COALESCE(SUM(amount) FILTER (
        WHERE payer_type = 'external' OR contribution_category = 'external'
      ), 0) AS external_contribution_total,
      COALESCE(SUM(amount) FILTER (
        WHERE payer_type IN ('member', 'internal')
           OR contribution_category IN ('internal', 'dues')
      ), 0) AS internal_contribution_total,
      COALESCE(SUM(amount) FILTER (
        WHERE payer_type = 'school' OR contribution_category = 'school'
      ), 0) AS school_contribution_total
    FROM public.payments
    WHERE status = 'recorded'
  ),
  exp AS (
    SELECT
      COALESCE(SUM(amount) FILTER (WHERE status = 'approved'), 0) AS total_spent,
      COALESCE(SUM(amount) FILTER (WHERE status = 'pending_approval'), 0) AS pending_expenses
    FROM public.expenses
  )
  SELECT
    inc.total_income,
    exp.total_spent,
    (inc.total_income - exp.total_spent) AS current_balance,
    inc.external_contribution_total,
    inc.internal_contribution_total,
    inc.school_contribution_total,
    exp.pending_expenses
  FROM inc, exp;
$$ LANGUAGE sql STABLE SECURITY DEFINER;
