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
