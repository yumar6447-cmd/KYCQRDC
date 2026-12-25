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
