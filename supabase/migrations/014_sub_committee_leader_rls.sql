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
