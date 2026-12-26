-- Phase 9: Add blood_group to profiles for Member & Executive Profile editing
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS blood_group TEXT
  CHECK (blood_group IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'));
