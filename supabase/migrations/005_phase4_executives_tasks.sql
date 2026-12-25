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
