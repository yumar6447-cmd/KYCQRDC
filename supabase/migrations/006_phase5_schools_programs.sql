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
