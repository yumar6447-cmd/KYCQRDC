-- Phase 20: Agreements, Registration Limits, Member Application Fields, Member ID Format & Home CMS

-- 1. Member ID sequence & generator in KYCQRDC/MEM/001 format
CREATE SEQUENCE IF NOT EXISTS public.member_code_seq START 1;

CREATE OR REPLACE FUNCTION public.generate_membership_no()
RETURNS TEXT AS $$
DECLARE
  next_val BIGINT;
BEGIN
  next_val := nextval('public.member_code_seq');
  RETURN 'KYCQRDC/MEM/' || lpad(next_val::TEXT, 3, '0');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.resolve_member_login_email(p_identifier TEXT)
RETURNS TEXT AS $$
  SELECT email FROM public.profiles
  WHERE lower(email) = lower(p_identifier)
     OR upper(membership_no) = upper(p_identifier)
  LIMIT 1;
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- 2. Enrich member_applications & profiles with full registration details + agreement tracking
ALTER TABLE public.member_applications
  ADD COLUMN IF NOT EXISTS whatsapp TEXT,
  ADD COLUMN IF NOT EXISTS area TEXT,
  ADD COLUMN IF NOT EXISTS lga TEXT,
  ADD COLUMN IF NOT EXISTS occupation_or_school TEXT,
  ADD COLUMN IF NOT EXISTS islamic_education TEXT,
  ADD COLUMN IF NOT EXISTS western_education TEXT,
  ADD COLUMN IF NOT EXISTS skills TEXT,
  ADD COLUMN IF NOT EXISTS help_area TEXT,
  ADD COLUMN IF NOT EXISTS next_of_kin_name TEXT,
  ADD COLUMN IF NOT EXISTS next_of_kin_relationship TEXT,
  ADD COLUMN IF NOT EXISTS next_of_kin_phone TEXT,
  ADD COLUMN IF NOT EXISTS next_of_kin_address TEXT,
  ADD COLUMN IF NOT EXISTS declaration_name TEXT,
  ADD COLUMN IF NOT EXISTS declaration_date DATE,
  ADD COLUMN IF NOT EXISTS payment_receipt_url TEXT,
  ADD COLUMN IF NOT EXISTS agreement_accepted BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS agreement_name TEXT,
  ADD COLUMN IF NOT EXISTS agreement_version TEXT,
  ADD COLUMN IF NOT EXISTS agreement_accepted_at TIMESTAMPTZ;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS whatsapp TEXT,
  ADD COLUMN IF NOT EXISTS area TEXT,
  ADD COLUMN IF NOT EXISTS lga TEXT,
  ADD COLUMN IF NOT EXISTS occupation_or_school TEXT,
  ADD COLUMN IF NOT EXISTS islamic_education TEXT,
  ADD COLUMN IF NOT EXISTS western_education TEXT,
  ADD COLUMN IF NOT EXISTS skills TEXT,
  ADD COLUMN IF NOT EXISTS help_area TEXT,
  ADD COLUMN IF NOT EXISTS next_of_kin_name TEXT,
  ADD COLUMN IF NOT EXISTS next_of_kin_relationship TEXT,
  ADD COLUMN IF NOT EXISTS next_of_kin_phone TEXT,
  ADD COLUMN IF NOT EXISTS next_of_kin_address TEXT;

-- 3. Agreement tracking on schools
ALTER TABLE public.schools
  ADD COLUMN IF NOT EXISTS agreement_accepted BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS agreement_name TEXT,
  ADD COLUMN IF NOT EXISTS agreement_version TEXT,
  ADD COLUMN IF NOT EXISTS agreement_accepted_at TIMESTAMPTZ;

-- 4. Versioned Agreement Notes, Registration Controls, and Home CMS Settings
INSERT INTO public.system_settings (key, value, category, description, is_public)
VALUES
  (
    'member_agreement',
    jsonb_build_object(
      'version', 'v1',
      'title', 'MEMBER AGREEMENT: JOINING KYCQRDC',
      'body', E'By joining, I agree that I will:\n1. Obey the committee''s bye-law and lawful decisions.\n2. Attend meetings on time and give a reason if I cannot attend.\n3. Carry out my assigned duties and report truthfully.\n4. Pay the ₦1,500 joining fee, ₦1,000 ID card fee and ₦500 monthly dues.\n5. Pay applicable fines: ₦300 for missing a meeting, ₦100 for lateness, and ₦1,000 for missing the AGM, breaking rules or failing to do my duty.\n6. Respect leaders and members, and keep committee matters private.\n7. Avoid threats, fighting, bribery and favouritism.\nI understand that breaking these rules can lead to a warning, fine, suspension or removal.\nFor applicants under 18, a parent or guardian must also agree.'
    ),
    'rules',
    'Member registration agreement note and version',
    TRUE
  ),
  (
    'school_agreement',
    jsonb_build_object(
      'version', 'v1',
      'title', 'SCHOOL AGREEMENT: REGISTERING FOR A KYCQRDC PROGRAM',
      'body', E'On behalf of our school, I agree that:\n1. I am authorised to register this school.\n2. The information we provide is true and complete.\n3. Our school will pay the program fee of ₦5,000 and ₦2,000 for each registered student, by the deadline.\n4. Our registration must be approved by the committee before we register students.\n5. Our school and students will obey the program rules and respect the judges and organisers.\n6. We have parents'' or guardians'' consent for students to participate, and will state whether they may be photographed or recorded.\nI understand that false information or breaking the rules can lead to rejection or disqualification.'
    ),
    'rules',
    'School registration agreement note and version',
    TRUE
  ),
  (
    'registration_controls',
    '{"member_open": true, "member_limit": null, "school_open": true, "school_limit": null}'::jsonb,
    'rules',
    'Open/close and maximum capacity limits for Member and School registration',
    TRUE
  )
ON CONFLICT (key) DO NOTHING;
