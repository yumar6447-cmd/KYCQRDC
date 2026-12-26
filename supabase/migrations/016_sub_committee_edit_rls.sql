-- Phase 16: Allow Sub-Committee Leaders to update their own sub-committee details
CREATE POLICY "Sub-committee leader updates own sub-committee"
  ON public.sub_committees FOR UPDATE
  USING (leader_id = public.current_profile_id())
  WITH CHECK (leader_id = public.current_profile_id());
