-- Phase 18: Password Privacy, School Registration Portal Fields, School Code & Configurable Fees

-- 1. Clear stored plaintext passwords so no one (including Super Admin) can view saved passwords
UPDATE public.profiles SET admin_visible_password = NULL WHERE admin_visible_password IS NOT NULL;

-- 2. School ID Sequence & Generator (e.g., KYCQRDC/SCH/001)
CREATE SEQUENCE IF NOT EXISTS public.school_code_seq START 1;

CREATE OR REPLACE FUNCTION public.generate_school_code()
RETURNS TEXT AS $$
DECLARE
  seq_val BIGINT;
BEGIN
  seq_val := nextval('public.school_code_seq');
  RETURN 'KYCQRDC/SCH/' || lpad(seq_val::TEXT, 3, '0');
END;
$$ LANGUAGE plpgsql;

-- 3. Enrich schools table for full School Registration Portal
ALTER TABLE public.schools
  ADD COLUMN IF NOT EXISTS school_code TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS name_ar TEXT,
  ADD COLUMN IF NOT EXISTS area TEXT,
  ADD COLUMN IF NOT EXISTS lga TEXT,
  ADD COLUMN IF NOT EXISTS teachers_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS head_phone TEXT,
  ADD COLUMN IF NOT EXISTS head_email TEXT,
  ADD COLUMN IF NOT EXISTS contact_position TEXT,
  ADD COLUMN IF NOT EXISTS contact_whatsapp TEXT,
  ADD COLUMN IF NOT EXISTS contact_email TEXT,
  ADD COLUMN IF NOT EXISTS payment_method TEXT,
  ADD COLUMN IF NOT EXISTS payment_date DATE,
  ADD COLUMN IF NOT EXISTS payment_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS payment_receipt_url TEXT,
  ADD COLUMN IF NOT EXISTS rules_agreed BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS representative_name TEXT,
  ADD COLUMN IF NOT EXISTS agreement_date DATE;

-- 4. Configurable School Program Fee (₦5,000) & Student Fee (₦2,000) in system_settings
INSERT INTO public.system_settings (key, value, category, description, is_public)
VALUES
  ('fee_school_program_default', '{"amount": 5000, "currency": "NGN"}', 'fees', 'Program fee per school for each program', TRUE),
  ('fee_school_student_default', '{"amount": 2000, "currency": "NGN"}', 'fees', 'Student registration fee for each registered student', TRUE)
ON CONFLICT (key) DO NOTHING;

-- 5. Allow lookup of school email by school_code during login
CREATE OR REPLACE FUNCTION public.resolve_school_login_email(p_identifier TEXT)
RETURNS TEXT AS $$
  SELECT email FROM public.schools
  WHERE lower(email) = lower(p_identifier)
     OR upper(school_code) = upper(p_identifier)
  LIMIT 1;
$$ LANGUAGE sql STABLE SECURITY DEFINER;
