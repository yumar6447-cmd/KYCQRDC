-- Phase 12: Comprehensive Enhancements

-- 1. Profiles: Visible password (for Super Admin) & Member Edit Approval workflow
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS visible_password TEXT,
  ADD COLUMN IF NOT EXISTS pending_edits JSONB,
  ADD COLUMN IF NOT EXISTS edit_status TEXT NOT NULL DEFAULT 'none'
    CHECK (edit_status IN ('none', 'pending', 'approved', 'rejected'));

-- 2. Competition Scores: Grade + Online JPG Certificate & Physical Collection tracking
ALTER TABLE public.competition_scores
  ADD COLUMN IF NOT EXISTS grade TEXT,
  ADD COLUMN IF NOT EXISTS certificate_mode TEXT DEFAULT 'online' CHECK (certificate_mode IN ('online', 'physical')),
  ADD COLUMN IF NOT EXISTS certificate_image_url TEXT,
  ADD COLUMN IF NOT EXISTS physical_collected BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS physical_collected_at TIMESTAMPTZ;

-- 3. Allow approved schools to update and delete their own registered students
CREATE POLICY "School updates own students"
  ON public.program_students FOR UPDATE
  USING (school_id = public.current_school_id())
  WITH CHECK (school_id = public.current_school_id());

CREATE POLICY "School deletes own students"
  ON public.program_students FOR DELETE
  USING (school_id = public.current_school_id());

-- 4. Seed Moniepoint Committee Bank Account in system_settings (editable & expandable by Super Admin)
INSERT INTO public.system_settings (key, value, category, description, is_public)
VALUES (
  'committee_bank_accounts',
  '[{"id":"default-moniepoint","bank_name":"Moniepoint","account_name":"Kadaure youth committee for Qur’anic Recitation and Development Concept","account_number":"9121638807","is_active":true}]'::jsonb,
  'organization',
  'Committee bank account(s) for dues, fees, and school payments',
  TRUE
)
ON CONFLICT (key) DO UPDATE
SET value = EXCLUDED.value, is_public = TRUE;
