-- Phase 1: Core Schema, Roles, Settings, Audit Logs & Row-Level Security (RLS)
-- Aligned with Nigeria Data Protection Act 2023 (NDPA 2023)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Enums
DO $$ BEGIN
  CREATE TYPE user_role_type AS ENUM ('super_admin', 'executive', 'member', 'school');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE member_status AS ENUM ('pending', 'active', 'suspended', 'removed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE appointment_type AS ENUM ('elected', 'appointed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 1. Profiles (linked 1:1 to auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  membership_no TEXT UNIQUE,
  role_type user_role_type NOT NULL DEFAULT 'member',
  full_name TEXT NOT NULL,
  photo_url TEXT,
  phone TEXT,
  email TEXT NOT NULL,
  address TEXT,
  dob DATE,
  gender TEXT CHECK (gender IN ('male', 'female')),
  is_under_18 BOOLEAN NOT NULL DEFAULT FALSE,
  guardian_name TEXT,
  guardian_contact TEXT,
  guardian_consent_url TEXT,
  status member_status NOT NULL DEFAULT 'pending',
  joined_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Roles & Executive Offices (Super Admin can add, rename, or remove)
CREATE TABLE IF NOT EXISTS public.roles_and_offices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  name_en TEXT NOT NULL,
  name_ha TEXT,
  name_ar TEXT,
  duties_en TEXT,
  duties_ha TEXT,
  duties_ar TEXT,
  is_executive BOOLEAN NOT NULL DEFAULT TRUE,
  is_finance BOOLEAN NOT NULL DEFAULT FALSE,
  is_readonly_auditor BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Office Tenures (2 years, max 2 consecutive terms)
CREATE TABLE IF NOT EXISTS public.office_tenures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  office_id UUID NOT NULL REFERENCES public.roles_and_offices(id) ON DELETE CASCADE,
  term_number INTEGER NOT NULL DEFAULT 1 CHECK (term_number BETWEEN 1 AND 2),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  appointment appointment_type NOT NULL DEFAULT 'elected',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. System Settings (Dynamic rules, fees, fines, toggles without code)
CREATE TABLE IF NOT EXISTS public.system_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('fees', 'fines', 'rules', 'branding', 'integrations', 'organization')),
  description TEXT,
  is_public BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Immutable Audit Logs (Cannot be updated or deleted)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID REFERENCES auth.users(id),
  actor_profile_id UUID REFERENCES public.profiles(id),
  action TEXT NOT NULL,
  target_table TEXT NOT NULL,
  target_id TEXT,
  old_data JSONB,
  new_data JSONB,
  reason TEXT,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Translations (English, Hausa, Arabic with human-review flag)
CREATE TABLE IF NOT EXISTS public.translations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  t_key TEXT UNIQUE NOT NULL,
  en TEXT NOT NULL,
  ha TEXT,
  ar TEXT,
  ha_reviewed BOOLEAN NOT NULL DEFAULT FALSE,
  ar_reviewed BOOLEAN NOT NULL DEFAULT FALSE,
  reviewed_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Login Attempts (Server-side rate limiting)
CREATE TABLE IF NOT EXISTS public.login_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  identifier TEXT NOT NULL,
  ip_address TEXT,
  succeeded BOOLEAN NOT NULL DEFAULT FALSE,
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_login_attempts_lookup
  ON public.login_attempts (identifier, attempted_at DESC);

-- Updated_at trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_offices_updated_at ON public.roles_and_offices;
CREATE TRIGGER trg_offices_updated_at BEFORE UPDATE ON public.roles_and_offices FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_tenures_updated_at ON public.office_tenures;
CREATE TRIGGER trg_tenures_updated_at BEFORE UPDATE ON public.office_tenures FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_settings_updated_at ON public.system_settings;
CREATE TRIGGER trg_settings_updated_at BEFORE UPDATE ON public.system_settings FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_translations_updated_at ON public.translations;
CREATE TRIGGER trg_translations_updated_at BEFORE UPDATE ON public.translations FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Prevent DELETE or UPDATE on audit_logs
CREATE OR REPLACE FUNCTION public.prevent_audit_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Audit logs are immutable and cannot be modified or deleted.';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_no_update ON public.audit_logs;
CREATE TRIGGER trg_audit_no_update BEFORE UPDATE OR DELETE ON public.audit_logs FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_mutation();

-- Helper RLS Functions (SECURITY DEFINER)
CREATE OR REPLACE FUNCTION public.current_profile_id()
RETURNS UUID AS $$
  SELECT id FROM public.profiles WHERE user_id = auth.uid() LIMIT 1;
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE user_id = auth.uid()
      AND role_type = 'super_admin'
      AND status = 'active'
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.has_office(office_slug TEXT)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.office_tenures ot
    JOIN public.roles_and_offices ro ON ro.id = ot.office_id
    JOIN public.profiles p ON p.id = ot.profile_id
    WHERE p.user_id = auth.uid()
      AND p.status = 'active'
      AND ot.is_active = TRUE
      AND ro.slug = office_slug
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_finance_officer()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.office_tenures ot
    JOIN public.roles_and_offices ro ON ro.id = ot.office_id
    JOIN public.profiles p ON p.id = ot.profile_id
    WHERE p.user_id = auth.uid()
      AND p.status = 'active'
      AND ot.is_active = TRUE
      AND ro.is_finance = TRUE
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_auditor()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.office_tenures ot
    JOIN public.roles_and_offices ro ON ro.id = ot.office_id
    JOIN public.profiles p ON p.id = ot.profile_id
    WHERE p.user_id = auth.uid()
      AND p.status = 'active'
      AND ot.is_active = TRUE
      AND ro.is_readonly_auditor = TRUE
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles_and_offices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.office_tenures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.translations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.login_attempts ENABLE ROW LEVEL SECURITY;

-- RLS Policies: profiles
CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "Super Admin, Finance, and Auditor can view all profiles"
  ON public.profiles FOR SELECT
  USING (public.is_super_admin() OR public.is_finance_officer() OR public.is_auditor());

CREATE POLICY "Users can update safe fields on own profile"
  ON public.profiles FOR UPDATE
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Super Admin full control over profiles"
  ON public.profiles FOR ALL
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- RLS Policies: roles_and_offices
CREATE POLICY "Public can view active offices"
  ON public.roles_and_offices FOR SELECT
  USING (is_active = TRUE OR public.is_super_admin());

CREATE POLICY "Super Admin manages offices"
  ON public.roles_and_offices FOR ALL
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- RLS Policies: office_tenures
CREATE POLICY "Public can view active executive tenures"
  ON public.office_tenures FOR SELECT
  USING (is_active = TRUE OR public.is_super_admin());

CREATE POLICY "Super Admin manages tenures"
  ON public.office_tenures FOR ALL
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- RLS Policies: system_settings
CREATE POLICY "Public can view public settings"
  ON public.system_settings FOR SELECT
  USING (is_public = TRUE OR public.is_super_admin());

CREATE POLICY "Super Admin manages all settings"
  ON public.system_settings FOR ALL
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- RLS Policies: audit_logs
CREATE POLICY "Super Admin and Auditor can read audit logs"
  ON public.audit_logs FOR SELECT
  USING (public.is_super_admin() OR public.is_auditor());

CREATE POLICY "Authenticated users can insert audit logs via server"
  ON public.audit_logs FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

-- RLS Policies: translations
CREATE POLICY "Public can read translations"
  ON public.translations FOR SELECT
  USING (TRUE);

CREATE POLICY "Super Admin manages translations"
  ON public.translations FOR ALL
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- RLS Policies: login_attempts (service_role only; no public access)
CREATE POLICY "Super Admin can view login attempts"
  ON public.login_attempts FOR SELECT
  USING (public.is_super_admin());
-- Phase 1 Seed Data: Executive Offices, Default Settings & Initial Translations

-- 1. Executive Offices (from Master Prompt Section 5)
INSERT INTO public.roles_and_offices (slug, name_en, duties_en, is_executive, is_finance, is_readonly_auditor, sort_order)
VALUES
  ('president', 'President', 'Leads the committee and meetings, represents it, appoints delegates, annual report', TRUE, FALSE, FALSE, 1),
  ('vice_president', 'Vice President', 'Assists and acts for the President', TRUE, FALSE, FALSE, 2),
  ('secretary', 'Secretary', 'Minutes, documents, internal communication', TRUE, FALSE, FALSE, 3),
  ('vice_secretary', 'Vice Secretary', 'Assists and stands in for the Secretary', TRUE, FALSE, FALSE, 4),
  ('treasurer', 'Treasurer', 'Keeps funds, records income and spending', TRUE, TRUE, FALSE, 5),
  ('financial_secretary', 'Financial Secretary', 'Collects dues and contributions, reports to Treasurer', TRUE, TRUE, FALSE, 6),
  ('auditor', 'Auditor', 'Checks accounts for errors or fraud (read-only, with audit notes)', TRUE, FALSE, TRUE, 7),
  ('vice_auditor', 'Vice Auditor', 'Assists and stands in for the Auditor', TRUE, FALSE, TRUE, 8),
  ('event_manager_1', 'Event Manager 1', 'Plan and run events and programs', TRUE, FALSE, FALSE, 9),
  ('event_manager_2', 'Event Manager 2', 'Plan and run events and programs', TRUE, FALSE, FALSE, 10),
  ('pro_1', 'P.R.O. 1', 'Publicity, news, meeting scheduling', TRUE, FALSE, FALSE, 11),
  ('pro_2', 'P.R.O. 2', 'Assists and stands in for P.R.O. 1', TRUE, FALSE, FALSE, 12),
  ('welfare', 'Welfare', 'Support for members in need, sickness and celebrations', TRUE, FALSE, FALSE, 13),
  ('discipline', 'Discipline', 'Records offences, warnings, fines, suspensions and appeals', TRUE, FALSE, FALSE, 14)
ON CONFLICT (slug) DO NOTHING;

-- 2. System Settings (from Master Prompt Sections 1, 5, 10, 11, 14)
INSERT INTO public.system_settings (key, value, category, description, is_public)
VALUES
  ('org_name', '{"en": "Kadaure Youth Committee for Qur''anic Recitation and Development Concept", "short": "KYCQRDC"}', 'organization', 'Committee full and short name', TRUE),
  ('org_address', '{"text": "Sarki Magaji Road, Kadaure New Millennium City, Kaduna"}', 'organization', 'Committee physical address', TRUE),
  ('bye_law_effective_date', '{"date": "2025-08-29"}', 'rules', 'Current Bye-Law effective date', TRUE),
  ('tenure_rules', '{"years": 2, "max_consecutive_terms": 2, "expiry_warning_days": 60}', 'rules', 'Executive tenure duration and limits', TRUE),
  ('fee_member_joining', '{"amount": 1500, "currency": "NGN"}', 'fees', 'Member joining fee', TRUE),
  ('fee_member_id_card', '{"amount": 1000, "currency": "NGN"}', 'fees', 'Member ID card fee', TRUE),
  ('fee_monthly_dues', '{"amount": 500, "currency": "NGN"}', 'fees', 'Monthly member dues', TRUE),
  ('fine_missed_meeting', '{"amount": 300, "currency": "NGN"}', 'fines', 'Fine for missing a regular meeting', TRUE),
  ('fine_late_meeting', '{"amount": 100, "currency": "NGN"}', 'fines', 'Fine for arriving late to a meeting', TRUE),
  ('fine_missed_agm', '{"amount": 1000, "currency": "NGN"}', 'fines', 'Fine for missing Annual General Meeting', TRUE),
  ('fine_breaking_rules', '{"amount": 1000, "currency": "NGN"}', 'fines', 'Fine for breaking committee rules', TRUE),
  ('fine_failing_duty', '{"amount": 1000, "currency": "NGN"}', 'fines', 'Fine for failing to do assigned duty', TRUE),
  ('fee_school_registration', '{"amount": 5000, "currency": "NGN"}', 'fees', 'School registration fee', TRUE),
  ('fee_school_annual', '{"amount": 2000, "currency": "NGN"}', 'fees', 'School annual fee', TRUE),
  ('school_program_discount_pct', '{"percent": 30}', 'fees', 'Discount for schools registered in the system', TRUE),
  ('paystack_enabled', '{"enabled": false}', 'integrations', 'Optional switch for Paystack online payments', FALSE),
  ('meeting_schedule_rules', '{"regular": "last_friday_monthly", "agm": "last_friday_august", "agenda_notice_hours": 24}', 'rules', 'Meeting schedule defaults', TRUE)
ON CONFLICT (key) DO NOTHING;
-- Phase 2: Public Website, News, Media (with Child Consent Gate), Bye-Law & CMS

-- 1. Venues & Programs (publicly readable; expanded in Phase 5)
CREATE TABLE IF NOT EXISTS public.venues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  address TEXT,
  capacity INTEGER,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.programs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title_en TEXT NOT NULL,
  title_ha TEXT,
  title_ar TEXT,
  program_type TEXT NOT NULL DEFAULT 'other'
    CHECK (program_type IN ('matayassara', 'musabaqa', 'muhadara', 'musaffa', 'inter_school', 'project', 'other')),
  description TEXT,
  venue_id UUID REFERENCES public.venues(id) ON DELETE SET NULL,
  start_date DATE,
  end_date DATE,
  registration_deadline DATE,
  eligibility TEXT,
  capacity INTEGER,
  fee_type TEXT NOT NULL DEFAULT 'per_school' CHECK (fee_type IN ('per_school', 'per_student')),
  base_fee NUMERIC(12, 2) NOT NULL DEFAULT 0,
  school_discount_pct NUMERIC(5, 2) NOT NULL DEFAULT 30,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. News & Announcements
CREATE TABLE IF NOT EXISTS public.news_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  title_en TEXT NOT NULL,
  title_ha TEXT,
  title_ar TEXT,
  body_en TEXT NOT NULL,
  body_ha TEXT,
  body_ar TEXT,
  cover_image_url TEXT,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  send_email_alert BOOLEAN NOT NULL DEFAULT FALSE,
  send_in_app_alert BOOLEAN NOT NULL DEFAULT TRUE,
  published_at TIMESTAMPTZ,
  author_id UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Media Albums & Items (requires guardian consent before publishing children's images/voices)
CREATE TABLE IF NOT EXISTS public.media_albums (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title_en TEXT NOT NULL,
  title_ha TEXT,
  title_ar TEXT,
  description TEXT,
  program_id UUID REFERENCES public.programs(id) ON DELETE SET NULL,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.media_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  album_id UUID NOT NULL REFERENCES public.media_albums(id) ON DELETE CASCADE,
  media_type TEXT NOT NULL CHECK (media_type IN ('image', 'video', 'audio')),
  title TEXT,
  url TEXT NOT NULL,
  has_children BOOLEAN NOT NULL DEFAULT FALSE,
  guardian_consent_verified BOOLEAN NOT NULL DEFAULT FALSE,
  consent_note TEXT,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  uploaded_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_child_consent_before_publish
    CHECK (NOT (is_published = TRUE AND has_children = TRUE AND guardian_consent_verified = FALSE))
);

-- 4. Bye-Law Versions (keep effective date 29/08/2025 & past versions)
CREATE TABLE IF NOT EXISTS public.bye_law_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  version_label TEXT NOT NULL,
  effective_date DATE NOT NULL,
  content_en TEXT NOT NULL,
  content_ha TEXT,
  content_ar TEXT,
  pdf_url TEXT,
  is_current BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. CMS Pages & Menus (Super Admin managed)
CREATE TABLE IF NOT EXISTS public.cms_pages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  title_en TEXT NOT NULL,
  title_ha TEXT,
  title_ar TEXT,
  body_en TEXT NOT NULL,
  body_ha TEXT,
  body_ar TEXT,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.cms_menus (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  label_en TEXT NOT NULL,
  label_ha TEXT,
  label_ar TEXT,
  href TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 10,
  is_visible BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Contact Inquiries
CREATE TABLE IF NOT EXISTS public.contact_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  is_resolved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Helper: check if user is P.R.O. 1 or 2
CREATE OR REPLACE FUNCTION public.is_pro_officer()
RETURNS BOOLEAN AS $$
  SELECT public.has_office('pro_1') OR public.has_office('pro_2');
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Enable RLS
ALTER TABLE public.venues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.programs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.news_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_albums ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bye_law_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cms_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cms_menus ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Public can view venues" ON public.venues FOR SELECT USING (TRUE);
CREATE POLICY "Super Admin manages venues" ON public.venues FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

CREATE POLICY "Public can view published programs" ON public.programs FOR SELECT USING (is_published = TRUE OR public.is_super_admin());
CREATE POLICY "Super Admin manages programs" ON public.programs FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

CREATE POLICY "Public can view published news" ON public.news_posts FOR SELECT USING (is_published = TRUE OR public.is_super_admin() OR public.is_pro_officer());
CREATE POLICY "Admin and PRO manage news" ON public.news_posts FOR ALL USING (public.is_super_admin() OR public.is_pro_officer()) WITH CHECK (public.is_super_admin() OR public.is_pro_officer());

CREATE POLICY "Public can view published albums" ON public.media_albums FOR SELECT USING (is_published = TRUE OR public.is_super_admin() OR public.is_pro_officer());
CREATE POLICY "Admin and PRO manage albums" ON public.media_albums FOR ALL USING (public.is_super_admin() OR public.is_pro_officer()) WITH CHECK (public.is_super_admin() OR public.is_pro_officer());

CREATE POLICY "Public can view consented published media" ON public.media_items FOR SELECT
  USING ((is_published = TRUE AND (has_children = FALSE OR guardian_consent_verified = TRUE)) OR public.is_super_admin() OR public.is_pro_officer());
CREATE POLICY "Admin and PRO manage media items" ON public.media_items FOR ALL
  USING (public.is_super_admin() OR public.is_pro_officer()) WITH CHECK (public.is_super_admin() OR public.is_pro_officer());

CREATE POLICY "Public can view bye-law versions" ON public.bye_law_versions FOR SELECT USING (TRUE);
CREATE POLICY "Super Admin manages bye-law versions" ON public.bye_law_versions FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

CREATE POLICY "Public can view published CMS pages" ON public.cms_pages FOR SELECT USING (is_published = TRUE OR public.is_super_admin());
CREATE POLICY "Super Admin manages CMS pages" ON public.cms_pages FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

CREATE POLICY "Public can view visible menus" ON public.cms_menus FOR SELECT USING (is_visible = TRUE OR public.is_super_admin());
CREATE POLICY "Super Admin manages menus" ON public.cms_menus FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

CREATE POLICY "Anyone can submit contact message" ON public.contact_messages FOR INSERT WITH CHECK (TRUE);
CREATE POLICY "Admin and PRO view contact messages" ON public.contact_messages FOR SELECT USING (public.is_super_admin() OR public.is_pro_officer());
CREATE POLICY "Admin and PRO update contact messages" ON public.contact_messages FOR UPDATE USING (public.is_super_admin() OR public.is_pro_officer());

-- Seed current Bye-Law record (effective 29/08/2025)
INSERT INTO public.bye_law_versions (version_label, effective_date, content_en, is_current)
VALUES (
  '2025 Edition',
  '2025-08-29',
  'Kadaure Youth Committee for Qur''anic Recitation and Development Concept (KYCQRDC) Bye-Law — Effective 29 August 2025. Full official text can be uploaded or updated by the Super Admin in the CMS.',
  TRUE
)
ON CONFLICT DO NOTHING;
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
-- Phase 4: Executive Reports, Tasks & Sub-Committees

-- 1. Executive Reports (Draft -> Submitted -> Reviewed)
CREATE TABLE IF NOT EXISTS public.executive_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  office_id UUID NOT NULL REFERENCES public.roles_and_offices(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  period TEXT NOT NULL,
  is_annual_report BOOLEAN NOT NULL DEFAULT FALSE,
  content TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'reviewed')),
  reviewed_by UUID REFERENCES public.profiles(id),
  reviewed_at TIMESTAMPTZ,
  review_notes TEXT,
  shared_with_members BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Tasks (Yearly, monthly, or ad-hoc tasks with deadlines)
CREATE TABLE IF NOT EXISTS public.tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  assigned_to_profile_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  assigned_by UUID REFERENCES public.profiles(id),
  cadence TEXT NOT NULL DEFAULT 'ad_hoc' CHECK (cadence IN ('monthly', 'yearly', 'ad_hoc')),
  due_date DATE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'overdue')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Sub-Committees
CREATE TABLE IF NOT EXISTS public.sub_committees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  leader_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.sub_committee_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sub_committee_id UUID NOT NULL REFERENCES public.sub_committees(id) ON DELETE CASCADE,
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (sub_committee_id, profile_id)
);

CREATE TABLE IF NOT EXISTS public.sub_committee_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sub_committee_id UUID NOT NULL REFERENCES public.sub_committees(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'reviewed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Triggers
DROP TRIGGER IF EXISTS trg_exec_reports_updated_at ON public.executive_reports;
CREATE TRIGGER trg_exec_reports_updated_at BEFORE UPDATE ON public.executive_reports FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_tasks_updated_at ON public.tasks;
CREATE TRIGGER trg_tasks_updated_at BEFORE UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_sub_committees_updated_at ON public.sub_committees;
CREATE TRIGGER trg_sub_committees_updated_at BEFORE UPDATE ON public.sub_committees FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_sub_committee_reports_updated_at ON public.sub_committee_reports;
CREATE TRIGGER trg_sub_committee_reports_updated_at BEFORE UPDATE ON public.sub_committee_reports FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Enable RLS
ALTER TABLE public.executive_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sub_committees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sub_committee_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sub_committee_reports ENABLE ROW LEVEL SECURITY;

-- RLS Policies: executive_reports
CREATE POLICY "Authors manage own draft/submitted reports"
  ON public.executive_reports FOR ALL
  USING (author_id = public.current_profile_id() OR public.is_super_admin())
  WITH CHECK (author_id = public.current_profile_id() OR public.is_super_admin());

CREATE POLICY "Members can view shared annual reports"
  ON public.executive_reports FOR SELECT
  USING (shared_with_members = TRUE AND status IN ('submitted', 'reviewed'));

-- RLS Policies: tasks
CREATE POLICY "Members view own tasks"
  ON public.tasks FOR SELECT
  USING (assigned_to_profile_id = public.current_profile_id() OR public.is_super_admin());

CREATE POLICY "Members update own task status"
  ON public.tasks FOR UPDATE
  USING (assigned_to_profile_id = public.current_profile_id() OR public.is_super_admin())
  WITH CHECK (assigned_to_profile_id = public.current_profile_id() OR public.is_super_admin());

CREATE POLICY "Super Admin manages all tasks"
  ON public.tasks FOR ALL
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- RLS Policies: sub_committees
CREATE POLICY "Authenticated users view active sub-committees"
  ON public.sub_committees FOR SELECT
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "Super Admin manages sub-committees"
  ON public.sub_committees FOR ALL
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

CREATE POLICY "Authenticated users view sub-committee members"
  ON public.sub_committee_members FOR SELECT
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "Super Admin manages sub-committee members"
  ON public.sub_committee_members FOR ALL
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

CREATE POLICY "Sub-committee members & Admin manage reports"
  ON public.sub_committee_reports FOR ALL
  USING (
    public.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.sub_committee_members scm
      WHERE scm.sub_committee_id = sub_committee_reports.sub_committee_id
        AND scm.profile_id = public.current_profile_id()
    )
    OR EXISTS (
      SELECT 1 FROM public.sub_committees sc
      WHERE sc.id = sub_committee_reports.sub_committee_id
        AND sc.leader_id = public.current_profile_id()
    )
  );
-- Phase 5: Schools, Programs, Subjects, Student Registration & Competition Results

-- 1. Schools
CREATE TABLE IF NOT EXISTS public.schools (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  head_name TEXT NOT NULL,
  contact_person TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  student_count_estimate INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'suspended')),
  decision_reason TEXT,
  reviewed_by UUID REFERENCES public.profiles(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Program Subjects / Categories
CREATE TABLE IF NOT EXISTS public.program_subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id UUID NOT NULL REFERENCES public.programs(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT,
  fee_override NUMERIC(12, 2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. School Requests to Join Programs
CREATE TABLE IF NOT EXISTS public.school_program_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  program_id UUID NOT NULL REFERENCES public.programs(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'accepted', 'rejected')),
  reviewed_by UUID REFERENCES public.profiles(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (school_id, program_id)
);

-- 4. Participating Students (only allowed after school_program_requests.status = 'accepted')
CREATE TABLE IF NOT EXISTS public.program_students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  program_id UUID NOT NULL REFERENCES public.programs(id) ON DELETE CASCADE,
  subject_id UUID REFERENCES public.program_subjects(id) ON DELETE SET NULL,
  subject_name TEXT NOT NULL,
  student_name TEXT NOT NULL,
  gender TEXT NOT NULL CHECK (gender IN ('male', 'female')),
  age_or_class TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Judges' Scores, Rankings, Published Results & Certificates
CREATE TABLE IF NOT EXISTS public.competition_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id UUID NOT NULL REFERENCES public.programs(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.program_students(id) ON DELETE CASCADE,
  judge_name TEXT,
  score NUMERIC(6, 2) NOT NULL DEFAULT 0,
  remarks TEXT,
  rank INTEGER,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  certificate_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (program_id, student_id)
);

-- Triggers
DROP TRIGGER IF EXISTS trg_schools_updated_at ON public.schools;
CREATE TRIGGER trg_schools_updated_at BEFORE UPDATE ON public.schools FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_competition_scores_updated_at ON public.competition_scores;
CREATE TRIGGER trg_competition_scores_updated_at BEFORE UPDATE ON public.competition_scores FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Helper: current school ID for logged-in school user
CREATE OR REPLACE FUNCTION public.current_school_id()
RETURNS UUID AS $$
  SELECT id FROM public.schools WHERE user_id = auth.uid() AND status = 'approved' LIMIT 1;
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Enable RLS
ALTER TABLE public.schools ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.program_subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_program_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.program_students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.competition_scores ENABLE ROW LEVEL SECURITY;

-- RLS Policies: schools
CREATE POLICY "Anyone can submit school registration"
  ON public.schools FOR INSERT WITH CHECK (TRUE);

CREATE POLICY "School views own record"
  ON public.schools FOR SELECT
  USING (user_id = auth.uid() OR public.is_super_admin() OR public.is_finance_officer() OR public.is_auditor());

CREATE POLICY "Super Admin manages schools"
  ON public.schools FOR ALL
  USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- RLS Policies: program_subjects
CREATE POLICY "Public views program subjects"
  ON public.program_subjects FOR SELECT USING (TRUE);

CREATE POLICY "Super Admin manages program subjects"
  ON public.program_subjects FOR ALL
  USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- RLS Policies: school_program_requests
CREATE POLICY "School views and creates own program requests"
  ON public.school_program_requests FOR SELECT
  USING (school_id = public.current_school_id() OR public.is_super_admin());

CREATE POLICY "Approved school can request to join program"
  ON public.school_program_requests FOR INSERT
  WITH CHECK (school_id = public.current_school_id());

CREATE POLICY "Super Admin manages school program requests"
  ON public.school_program_requests FOR ALL
  USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- RLS Policies: program_students (STRICT GATE: school must have accepted request)
CREATE POLICY "School views own students"
  ON public.program_students FOR SELECT
  USING (school_id = public.current_school_id() OR public.is_super_admin());

CREATE POLICY "Accepted school can register students"
  ON public.program_students FOR INSERT
  WITH CHECK (
    public.is_super_admin()
    OR (
      school_id = public.current_school_id()
      AND EXISTS (
        SELECT 1 FROM public.school_program_requests spr
        WHERE spr.school_id = program_students.school_id
          AND spr.program_id = program_students.program_id
          AND spr.status = 'accepted'
      )
    )
  );

CREATE POLICY "Super Admin manages program students"
  ON public.program_students FOR ALL
  USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- RLS Policies: competition_scores
CREATE POLICY "Public or school views published scores"
  ON public.competition_scores FOR SELECT
  USING (
    is_published = TRUE
    OR public.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.program_students ps
      WHERE ps.id = competition_scores.student_id
        AND ps.school_id = public.current_school_id()
        AND competition_scores.is_published = TRUE
    )
  );

CREATE POLICY "Super Admin manages competition scores"
  ON public.competition_scores FOR ALL
  USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());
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
DROP FUNCTION IF EXISTS public.get_committee_financial_summary();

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
-- Phase 7: Meetings, Attendance, Discipline, Q&A, Member Requests & Secret-Ballot Voting

-- 1. Meetings & Invitations
CREATE TABLE IF NOT EXISTS public.meetings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  meeting_type TEXT NOT NULL CHECK (meeting_type IN ('agm', 'regular', 'emergency', 'online')),
  mode TEXT NOT NULL CHECK (mode IN ('physical', 'online', 'hybrid')),
  venue_id UUID REFERENCES public.venues(id) ON DELETE SET NULL,
  livekit_room_name TEXT,
  scheduled_at TIMESTAMPTZ NOT NULL,
  agenda TEXT NOT NULL,
  agenda_sent_at TIMESTAMPTZ,
  minutes_text TEXT,
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.meeting_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id UUID NOT NULL REFERENCES public.meetings(id) ON DELETE CASCADE,
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (meeting_id, profile_id)
);

CREATE TABLE IF NOT EXISTS public.meeting_attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id UUID NOT NULL REFERENCES public.meetings(id) ON DELETE CASCADE,
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('present', 'late', 'absent_unexcused', 'excused')),
  excuse_reason TEXT,
  proposed_fine_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  fine_status TEXT NOT NULL DEFAULT 'none' CHECK (fine_status IN ('none', 'proposed', 'confirmed', 'waived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (meeting_id, profile_id)
);

-- 2. Discipline Cases (System only flags; a person decides)
CREATE TABLE IF NOT EXISTS public.discipline_cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  source TEXT NOT NULL DEFAULT 'manual_report' CHECK (source IN ('system_attendance_flag', 'manual_report')),
  offence_type TEXT NOT NULL,
  description TEXT NOT NULL,
  proposed_fine_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  action_taken TEXT CHECK (action_taken IN ('warning_1', 'warning_2', 'fine', 'suspension', 'removal', 'waived', 'reinstated')),
  member_response TEXT,
  remorse_statement TEXT,
  decided_by UUID REFERENCES public.profiles(id),
  status TEXT NOT NULL DEFAULT 'flagged' CHECK (status IN ('flagged', 'open', 'resolved', 'appealed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Member Requests
CREATE TABLE IF NOT EXISTS public.member_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  details TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'under_review', 'approved', 'rejected')),
  reviewer_notes TEXT,
  reviewed_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Q&A Board (with moderation)
CREATE TABLE IF NOT EXISTS public.qa_threads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  question TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'hidden')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.qa_replies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id UUID NOT NULL REFERENCES public.qa_threads(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reply_text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('pending', 'approved', 'hidden')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Secret-Ballot Elections & Bye-Law Amendments
CREATE TABLE IF NOT EXISTS public.elections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  election_type TEXT NOT NULL CHECK (election_type IN ('office_election', 'bye_law_amendment')),
  description TEXT,
  amendment_id UUID,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.election_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  election_id UUID NOT NULL REFERENCES public.elections(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  office_id UUID REFERENCES public.roles_and_offices(id) ON DELETE SET NULL
);

-- Tracks WHO voted (one member, one vote) without storing their choice
CREATE TABLE IF NOT EXISTS public.voter_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  election_id UUID NOT NULL REFERENCES public.elections(id) ON DELETE CASCADE,
  voter_profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  voted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (election_id, voter_profile_id)
);

-- Stores anonymized ballot choice (no voter_profile_id = secret ballot)
CREATE TABLE IF NOT EXISTS public.secret_ballots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  election_id UUID NOT NULL REFERENCES public.elections(id) ON DELETE CASCADE,
  option_id UUID NOT NULL REFERENCES public.election_options(id) ON DELETE CASCADE,
  cast_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.bye_law_amendments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  proposed_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  proposed_text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'voting', 'passed', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable RLS
ALTER TABLE public.meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meeting_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meeting_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.discipline_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qa_threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qa_replies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.elections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.election_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.voter_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.secret_ballots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bye_law_amendments ENABLE ROW LEVEL SECURITY;

-- Helper: Discipline Officer
CREATE OR REPLACE FUNCTION public.is_discipline_officer()
RETURNS BOOLEAN AS $$
  SELECT public.has_office('discipline');
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- RLS Policies
CREATE POLICY "Members view meetings" ON public.meetings FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Admin and PRO manage meetings" ON public.meetings FOR ALL
  USING (public.is_super_admin() OR public.is_pro_officer()) WITH CHECK (public.is_super_admin() OR public.is_pro_officer());

CREATE POLICY "Members view own invitations" ON public.meeting_invitations FOR SELECT
  USING (profile_id = public.current_profile_id() OR public.is_super_admin() OR public.is_pro_officer());
CREATE POLICY "Admin and PRO manage invitations" ON public.meeting_invitations FOR ALL
  USING (public.is_super_admin() OR public.is_pro_officer()) WITH CHECK (public.is_super_admin() OR public.is_pro_officer());

CREATE POLICY "Members view own attendance" ON public.meeting_attendance FOR SELECT
  USING (profile_id = public.current_profile_id() OR public.is_super_admin() OR public.is_pro_officer() OR public.is_discipline_officer());
CREATE POLICY "Admin, PRO, Discipline manage attendance" ON public.meeting_attendance FOR ALL
  USING (public.is_super_admin() OR public.is_pro_officer() OR public.is_discipline_officer())
  WITH CHECK (public.is_super_admin() OR public.is_pro_officer() OR public.is_discipline_officer());

CREATE POLICY "Members view and respond to own discipline cases" ON public.discipline_cases FOR SELECT
  USING (profile_id = public.current_profile_id() OR public.is_super_admin() OR public.is_discipline_officer());
CREATE POLICY "Members can update own response on discipline case" ON public.discipline_cases FOR UPDATE
  USING (profile_id = public.current_profile_id() OR public.is_super_admin() OR public.is_discipline_officer());
CREATE POLICY "Admin and Discipline manage discipline cases" ON public.discipline_cases FOR ALL
  USING (public.is_super_admin() OR public.is_discipline_officer()) WITH CHECK (public.is_super_admin() OR public.is_discipline_officer());

CREATE POLICY "Members manage own requests" ON public.member_requests FOR ALL
  USING (profile_id = public.current_profile_id() OR public.is_super_admin())
  WITH CHECK (profile_id = public.current_profile_id() OR public.is_super_admin());

CREATE POLICY "Members view approved QA and post new" ON public.qa_threads FOR SELECT
  USING (status = 'approved' OR author_id = public.current_profile_id() OR public.is_super_admin());
CREATE POLICY "Members create QA threads" ON public.qa_threads FOR INSERT
  WITH CHECK (author_id = public.current_profile_id());
CREATE POLICY "Admin moderates QA threads" ON public.qa_threads FOR ALL
  USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

CREATE POLICY "Members view approved QA replies and post" ON public.qa_replies FOR SELECT
  USING (status = 'approved' OR public.is_super_admin());
CREATE POLICY "Members post QA replies" ON public.qa_replies FOR INSERT
  WITH CHECK (author_id = public.current_profile_id());

CREATE POLICY "Members view active elections and options" ON public.elections FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Admin manages elections" ON public.elections FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

CREATE POLICY "Members view election options" ON public.election_options FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Admin manages election options" ON public.election_options FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

CREATE POLICY "Members view own voter receipt and cast once" ON public.voter_receipts FOR SELECT
  USING (voter_profile_id = public.current_profile_id() OR public.is_super_admin());
CREATE POLICY "Members insert own voter receipt" ON public.voter_receipts FOR INSERT
  WITH CHECK (voter_profile_id = public.current_profile_id());

CREATE POLICY "Authenticated members cast secret ballot" ON public.secret_ballots FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Members view ballot tallies" ON public.secret_ballots FOR SELECT
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "Members view and propose bye-law amendments" ON public.bye_law_amendments FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "Members propose bye-law amendments" ON public.bye_law_amendments FOR INSERT WITH CHECK (proposed_by = public.current_profile_id());
CREATE POLICY "Admin manages bye-law amendments" ON public.bye_law_amendments FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());
-- Phase 9: Add blood_group to profiles for Member & Executive Profile editing
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS blood_group TEXT
  CHECK (blood_group IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'));
-- Phase 10: Admin, School & Member Enhancements

-- 1. Schools: System School Discount flag (assigned by Super Admin)
ALTER TABLE public.schools
  ADD COLUMN IF NOT EXISTS has_system_discount BOOLEAN NOT NULL DEFAULT FALSE;

-- 2. Programs: Yearly flag, student reg fee, max students, age & class limits
ALTER TABLE public.programs
  ADD COLUMN IF NOT EXISTS is_yearly BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS student_registration_fee NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS max_students_per_school INTEGER,
  ADD COLUMN IF NOT EXISTS min_age INTEGER,
  ADD COLUMN IF NOT EXISTS max_age INTEGER,
  ADD COLUMN IF NOT EXISTS allowed_classes TEXT;

-- 3. School Program Requests: Super Admin overrides for total amount & max students
ALTER TABLE public.school_program_requests
  ADD COLUMN IF NOT EXISTS assigned_total_amount NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS max_students_override INTEGER;

-- 4. Program Students: Separate Age and Class columns
ALTER TABLE public.program_students
  ADD COLUMN IF NOT EXISTS student_age INTEGER,
  ADD COLUMN IF NOT EXISTS student_class TEXT;

-- 5. Invoices & Payments: Support project_contribution, program_id, receipt_url, pending_verification
ALTER TABLE public.invoices_and_charges
  ADD COLUMN IF NOT EXISTS program_id UUID REFERENCES public.programs(id) ON DELETE SET NULL;

ALTER TABLE public.invoices_and_charges
  DROP CONSTRAINT IF EXISTS invoices_and_charges_charge_type_check;
ALTER TABLE public.invoices_and_charges
  ADD CONSTRAINT invoices_and_charges_charge_type_check CHECK (
    charge_type IN ('joining', 'id_card', 'monthly_dues', 'school_reg', 'school_annual', 'program_fee', 'project_contribution', 'fine')
  );

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS program_id UUID REFERENCES public.programs(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS receipt_url TEXT;

ALTER TABLE public.payments
  DROP CONSTRAINT IF EXISTS payments_status_check;
ALTER TABLE public.payments
  ADD CONSTRAINT payments_status_check CHECK (status IN ('pending_verification', 'recorded', 'reversed'));

-- Allow approved schools to update their own school profile
CREATE POLICY "School updates own profile"
  ON public.schools FOR UPDATE
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Allow approved schools to upload payment receipts
CREATE POLICY "School can submit payment receipt"
  ON public.payments FOR INSERT
  WITH CHECK (payer_type = 'school' AND school_id = public.current_school_id());
-- Phase 11: Direct & CSV Member/School Import Fields

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS nationality TEXT,
  ADD COLUMN IF NOT EXISTS occupation TEXT,
  ADD COLUMN IF NOT EXISTS activities_note TEXT;

ALTER TABLE public.schools
  ADD COLUMN IF NOT EXISTS school_number TEXT;
-- Phase 12: Profile Edit Approvals, Password Visibility, Competition Grades, Certificates & School Student Policies

-- 1. Store admin-set/generated password reference for Super Admin visibility
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS admin_visible_password TEXT;

-- 2. Member Profile Edit Requests (Super Admin must approve member edits)
CREATE TABLE IF NOT EXISTS public.profile_edit_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  proposed_data JSONB NOT NULL,
  new_password TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by UUID REFERENCES public.profiles(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.profile_edit_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members view and create own profile edit requests"
  ON public.profile_edit_requests FOR SELECT
  USING (user_id = auth.uid() OR public.is_super_admin());

CREATE POLICY "Members insert own profile edit requests"
  ON public.profile_edit_requests FOR INSERT
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Super Admin manages profile edit requests"
  ON public.profile_edit_requests FOR ALL
  USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- 3. Competition Scores: Subject, Grade, Online JPG Certificate & Physical Collection
ALTER TABLE public.competition_scores
  ADD COLUMN IF NOT EXISTS subject_name TEXT,
  ADD COLUMN IF NOT EXISTS grade TEXT,
  ADD COLUMN IF NOT EXISTS certificate_delivery TEXT DEFAULT 'online' CHECK (certificate_delivery IN ('online', 'physical')),
  ADD COLUMN IF NOT EXISTS certificate_url TEXT,
  ADD COLUMN IF NOT EXISTS physical_collected BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS collected_at TIMESTAMPTZ;

-- Allow Executives to manage competition scores & certificates too
CREATE POLICY "Executives manage competition scores and certificates"
  ON public.competition_scores FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.user_id = auth.uid() AND p.role_type IN ('executive', 'super_admin') AND p.status = 'active'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.user_id = auth.uid() AND p.role_type IN ('executive', 'super_admin') AND p.status = 'active'
    )
  );

-- 4. Allow approved schools to edit or delete their own registered students
CREATE POLICY "School updates own students"
  ON public.program_students FOR UPDATE
  USING (school_id = public.current_school_id())
  WITH CHECK (school_id = public.current_school_id());

CREATE POLICY "School deletes own students"
  ON public.program_students FOR DELETE
  USING (school_id = public.current_school_id());
-- Phase 13: Support 'other_fee' in invoices_and_charges
ALTER TABLE public.invoices_and_charges
  DROP CONSTRAINT IF EXISTS invoices_and_charges_charge_type_check;

ALTER TABLE public.invoices_and_charges
  ADD CONSTRAINT invoices_and_charges_charge_type_check CHECK (
    charge_type IN (
      'joining', 'id_card', 'monthly_dues', 'school_reg', 'school_annual',
      'program_fee', 'project_contribution', 'fine', 'other_fee'
    )
  );
-- Phase 14: Allow Sub-Committee Leaders to add/remove members in their own sub-committee
CREATE POLICY "Sub-committee leader manages own committee members"
  ON public.sub_committee_members FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.sub_committees sc
      WHERE sc.id = sub_committee_members.sub_committee_id
        AND sc.leader_id = public.current_profile_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.sub_committees sc
      WHERE sc.id = sub_committee_members.sub_committee_id
        AND sc.leader_id = public.current_profile_id()
    )
  );
-- Phase 15: Enrich School Registration details (matching New Member Application)
ALTER TABLE public.schools
  ADD COLUMN IF NOT EXISTS logo_url TEXT,
  ADD COLUMN IF NOT EXISTS school_type TEXT,
  ADD COLUMN IF NOT EXISTS established_date DATE,
  ADD COLUMN IF NOT EXISTS reason_for_joining TEXT;
-- Phase 16: Allow Sub-Committee Leaders to update their own sub-committee details
CREATE POLICY "Sub-committee leader updates own sub-committee"
  ON public.sub_committees FOR UPDATE
  USING (leader_id = public.current_profile_id())
  WITH CHECK (leader_id = public.current_profile_id());
-- Phase 17: Allow Super Admin to Edit or Remove Payments (while still logging to audit_logs)
DROP TRIGGER IF EXISTS trg_no_delete_payments ON public.payments;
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


-- ============================================================================
-- Phase 19: Strict Sub-Committee Access Control, Real-Time Chat & Program Archiving
-- ============================================================================
CREATE OR REPLACE FUNCTION public.is_sub_committee_participant(p_sub_committee_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.sub_committees sc
    WHERE sc.id = p_sub_committee_id
      AND sc.is_active = TRUE
      AND (
        sc.leader_id = public.current_profile_id()
        OR EXISTS (
          SELECT 1 FROM public.sub_committee_members scm
          WHERE scm.sub_committee_id = sc.id
            AND scm.profile_id = public.current_profile_id()
        )
      )
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

DROP POLICY IF EXISTS "Authenticated users view active sub-committees" ON public.sub_committees;
CREATE POLICY "Assigned participants and Super Admin view sub-committees"
  ON public.sub_committees FOR SELECT
  USING (public.is_super_admin() OR public.is_sub_committee_participant(id));

DROP POLICY IF EXISTS "Authenticated users view sub-committee members" ON public.sub_committee_members;
CREATE POLICY "Assigned participants and Super Admin view sub-committee members"
  ON public.sub_committee_members FOR SELECT
  USING (public.is_super_admin() OR public.is_sub_committee_participant(sub_committee_id));

CREATE TABLE IF NOT EXISTS public.sub_committee_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sub_committee_id UUID NOT NULL REFERENCES public.sub_committees(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body TEXT NOT NULL DEFAULT '',
  attachment_path TEXT,
  attachment_name TEXT,
  attachment_type TEXT,
  is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_sub_committee_messages_updated_at ON public.sub_committee_messages;
CREATE TRIGGER trg_sub_committee_messages_updated_at
  BEFORE UPDATE ON public.sub_committee_messages
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.sub_committee_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Assigned participants and Super Admin view sub-committee chat"
  ON public.sub_committee_messages FOR SELECT
  USING (public.is_super_admin() OR public.is_sub_committee_participant(sub_committee_id));

CREATE POLICY "Assigned participants and Super Admin send sub-committee chat"
  ON public.sub_committee_messages FOR INSERT
  WITH CHECK (
    sender_id = public.current_profile_id()
    AND (public.is_super_admin() OR public.is_sub_committee_participant(sub_committee_id))
  );

CREATE POLICY "Super Admin moderates sub-committee chat"
  ON public.sub_committee_messages FOR UPDATE
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

CREATE POLICY "Super Admin deletes sub-committee chat"
  ON public.sub_committee_messages FOR DELETE
  USING (public.is_super_admin());

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'sub_committee_messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.sub_committee_messages;
  END IF;
END $$;

ALTER TABLE public.programs
  ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;


-- ============================================================================
-- Phase 20: Agreements, Registration Limits, Member Application Fields & CMS
-- ============================================================================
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

ALTER TABLE public.schools
  ADD COLUMN IF NOT EXISTS agreement_accepted BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS agreement_name TEXT,
  ADD COLUMN IF NOT EXISTS agreement_version TEXT,
  ADD COLUMN IF NOT EXISTS agreement_accepted_at TIMESTAMPTZ;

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


-- ============================================================================
-- Phase 21: Live Musabaqa Scoreboard
-- ============================================================================
ALTER TABLE public.programs
  ADD COLUMN IF NOT EXISTS rankings_released BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS tie_break_rule TEXT NOT NULL DEFAULT 'highest_tie_break_then_earliest';

CREATE TABLE IF NOT EXISTS public.musabaqa_criteria (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id UUID NOT NULL REFERENCES public.programs(id) ON DELETE CASCADE,
  subject_id UUID REFERENCES public.program_subjects(id) ON DELETE CASCADE,
  title_en TEXT NOT NULL,
  title_ha TEXT,
  max_marks NUMERIC(6, 2) NOT NULL DEFAULT 100 CHECK (max_marks > 0),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.musabaqa_judge_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id UUID NOT NULL REFERENCES public.programs(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES public.program_subjects(id) ON DELETE CASCADE,
  judge_profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (program_id, subject_id, judge_profile_id)
);

CREATE TABLE IF NOT EXISTS public.musabaqa_score_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id UUID NOT NULL REFERENCES public.programs(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.program_students(id) ON DELETE CASCADE,
  criterion_id UUID NOT NULL REFERENCES public.musabaqa_criteria(id) ON DELETE CASCADE,
  judge_profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  score NUMERIC(6, 2) NOT NULL DEFAULT 0 CHECK (score >= 0),
  tie_break_score NUMERIC(6, 2) NOT NULL DEFAULT 0 CHECK (tie_break_score >= 0),
  is_locked BOOLEAN NOT NULL DEFAULT FALSE,
  locked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_id, criterion_id, judge_profile_id)
);

CREATE TABLE IF NOT EXISTS public.musabaqa_score_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_id UUID NOT NULL REFERENCES public.musabaqa_score_entries(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.program_students(id) ON DELETE CASCADE,
  criterion_id UUID NOT NULL REFERENCES public.musabaqa_criteria(id) ON DELETE CASCADE,
  edited_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  old_score NUMERIC(6, 2) NOT NULL,
  new_score NUMERIC(6, 2) NOT NULL,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_musabaqa_score_entries_updated_at ON public.musabaqa_score_entries;
CREATE TRIGGER trg_musabaqa_score_entries_updated_at
  BEFORE UPDATE ON public.musabaqa_score_entries
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.musabaqa_criteria ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.musabaqa_judge_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.musabaqa_score_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.musabaqa_score_audit ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public views musabaqa criteria"
  ON public.musabaqa_criteria FOR SELECT USING (TRUE);

CREATE POLICY "Super Admin manages musabaqa criteria"
  ON public.musabaqa_criteria FOR ALL
  USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

CREATE POLICY "Judges view own assignments"
  ON public.musabaqa_judge_assignments FOR SELECT
  USING (judge_profile_id = public.current_profile_id() OR public.is_super_admin());

CREATE POLICY "Super Admin manages judge assignments"
  ON public.musabaqa_judge_assignments FOR ALL
  USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

CREATE POLICY "Assigned judges and Super Admin view score entries"
  ON public.musabaqa_score_entries FOR SELECT
  USING (
    public.is_super_admin()
    OR judge_profile_id = public.current_profile_id()
    OR EXISTS (
      SELECT 1 FROM public.programs p
      WHERE p.id = musabaqa_score_entries.program_id
        AND p.rankings_released = TRUE
    )
  );

CREATE POLICY "Assigned judges insert own score entries"
  ON public.musabaqa_score_entries FOR INSERT
  WITH CHECK (
    public.is_super_admin()
    OR (
      judge_profile_id = public.current_profile_id()
      AND EXISTS (
        SELECT 1 FROM public.program_students ps
        JOIN public.musabaqa_judge_assignments mja
          ON mja.program_id = ps.program_id
         AND mja.subject_id = ps.subject_id
        WHERE ps.id = musabaqa_score_entries.student_id
          AND mja.judge_profile_id = public.current_profile_id()
      )
    )
  );

CREATE POLICY "Super Admin and unlocked judges update score entries"
  ON public.musabaqa_score_entries FOR UPDATE
  USING (
    public.is_super_admin()
    OR (judge_profile_id = public.current_profile_id() AND is_locked = FALSE)
  )
  WITH CHECK (
    public.is_super_admin()
    OR judge_profile_id = public.current_profile_id()
  );

CREATE POLICY "Super Admin and judges view score audit"
  ON public.musabaqa_score_audit FOR SELECT
  USING (public.is_super_admin() OR edited_by = public.current_profile_id());

CREATE POLICY "Super Admin and judges insert score audit"
  ON public.musabaqa_score_audit FOR INSERT
  WITH CHECK (public.is_super_admin() OR edited_by = public.current_profile_id());


-- ============================================================================
-- Phase 22: School Registration Reference, Payment Verification & Strict RLS
-- ============================================================================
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


-- ============================================================================
-- Phase 23: Archives, Soft-Delete/Restore for Reversed Records, Schools, Elections & News
-- ============================================================================
ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS is_archived_by_admin BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS archived_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.invoices_and_charges
  ADD COLUMN IF NOT EXISTS is_archived_by_admin BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS archived_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.programs
  ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;

ALTER TABLE public.schools
  ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;

ALTER TABLE public.elections
  ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;

ALTER TABLE public.news_posts
  ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;


-- ============================================================================
-- Phase 24: New Member Interviews & Contribution Totals / External Contributions
-- ============================================================================
ALTER TABLE public.member_applications
  ADD COLUMN IF NOT EXISTS guardian_email TEXT;

ALTER TABLE public.member_applications
  DROP CONSTRAINT IF EXISTS member_applications_status_check;

ALTER TABLE public.member_applications
  ADD CONSTRAINT member_applications_status_check
  CHECK (status IN ('pending', 'interview_scheduled', 'interview_completed', 'accepted', 'rejected'));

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

INSERT INTO public.system_settings (key, value, category, description, is_public)
VALUES (
  'interview_required_before_approval',
  '{"enabled": true}'::jsonb,
  'rules',
  'Require completed interview before Super Admin can approve a new member application',
  FALSE
)
ON CONFLICT (key) DO NOTHING;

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
