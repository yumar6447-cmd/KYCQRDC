-- Phase 19: Strict Sub-Committee Access Control, Real-Time Chat & Program Archiving

-- 1. Helper to check if current user is assigned to an active sub-committee (avoids RLS recursion)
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

-- 2. Tighten Sub-Committee RLS so unassigned users cannot read sub-committees or member lists
DROP POLICY IF EXISTS "Authenticated users view active sub-committees" ON public.sub_committees;
CREATE POLICY "Assigned participants and Super Admin view sub-committees"
  ON public.sub_committees FOR SELECT
  USING (public.is_super_admin() OR public.is_sub_committee_participant(id));

DROP POLICY IF EXISTS "Authenticated users view sub-committee members" ON public.sub_committee_members;
CREATE POLICY "Assigned participants and Super Admin view sub-committee members"
  ON public.sub_committee_members FOR SELECT
  USING (public.is_super_admin() OR public.is_sub_committee_participant(sub_committee_id));

-- 3. Sub-Committee Real-Time Chat Messages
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

-- 4. Program Archiving Support (preserve registrations and payment records)
ALTER TABLE public.programs
  ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
