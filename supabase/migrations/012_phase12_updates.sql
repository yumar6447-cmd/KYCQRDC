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
