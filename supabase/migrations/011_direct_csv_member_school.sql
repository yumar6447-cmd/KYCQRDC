-- Phase 11: Direct & CSV Member/School Import Fields

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS nationality TEXT,
  ADD COLUMN IF NOT EXISTS occupation TEXT,
  ADD COLUMN IF NOT EXISTS activities_note TEXT;

ALTER TABLE public.schools
  ADD COLUMN IF NOT EXISTS school_number TEXT;
