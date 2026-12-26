-- Phase 15: Enrich School Registration details (matching New Member Application)
ALTER TABLE public.schools
  ADD COLUMN IF NOT EXISTS logo_url TEXT,
  ADD COLUMN IF NOT EXISTS school_type TEXT,
  ADD COLUMN IF NOT EXISTS established_date DATE,
  ADD COLUMN IF NOT EXISTS reason_for_joining TEXT;
