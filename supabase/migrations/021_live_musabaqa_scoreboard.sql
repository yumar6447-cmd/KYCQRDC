-- Phase 21: Live Musabaqa Scoreboard (Categories, Criteria, Judges, Locks & Audit)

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
