-- Phase 3: New Member Applications & Membership Number Sequence

CREATE SEQUENCE IF NOT EXISTS public.member_no_seq START 1;

CREATE OR REPLACE FUNCTION public.generate_membership_no()
RETURNS TEXT AS $$
DECLARE
  seq_val BIGINT;
BEGIN
  seq_val := nextval('public.member_no_seq');
  RETURN 'KYCQRDC-' || to_char(CURRENT_DATE, 'YYYY') || '-' || lpad(seq_val::TEXT, 4, '0');
END;
$$ LANGUAGE plpgsql;

CREATE TABLE IF NOT EXISTS public.member_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  photo_url TEXT,
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  address TEXT NOT NULL,
  dob DATE NOT NULL,
  gender TEXT NOT NULL CHECK (gender IN ('male', 'female')),
  reason_for_joining TEXT NOT NULL,
  is_under_18 BOOLEAN NOT NULL DEFAULT FALSE,
  guardian_name TEXT,
  guardian_phone TEXT,
  guardian_consent BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
  decision_reason TEXT,
  reviewed_by UUID REFERENCES public.profiles(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_under_18_guardian
    CHECK (
      is_under_18 = FALSE
      OR (guardian_name IS NOT NULL AND guardian_phone IS NOT NULL AND guardian_consent = TRUE)
    )
);

DROP TRIGGER IF EXISTS trg_member_applications_updated_at ON public.member_applications;
CREATE TRIGGER trg_member_applications_updated_at
  BEFORE UPDATE ON public.member_applications
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.member_applications ENABLE ROW LEVEL SECURITY;

-- Anyone can submit an application
CREATE POLICY "Anyone can submit member application"
  ON public.member_applications FOR INSERT
  WITH CHECK (TRUE);

-- Only Super Admin can view or update applications
CREATE POLICY "Super Admin manages member applications"
  ON public.member_applications FOR ALL
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());
