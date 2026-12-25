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
