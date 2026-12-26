-- Phase 10: Admin, School & Member Enhancements

-- 1. Schools: System School Discount flag (assigned by Super Admin)
ALTER TABLE public.schools
  ADD COLUMN IF NOT EXISTS has_system_discount BOOLEAN NOT NULL DEFAULT FALSE;

-- 2. Programs: Yearly flag, student reg fee, max students, age & class limits
ALTER TABLE public.programs
  ADD COLUMN IF NOT EXISTS is_yearly BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS student_registration_fee NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS max_students_per_school INTEGER,
  ADD COLUMN IF NOT EXISTS min_age INTEGER,
  ADD COLUMN IF NOT EXISTS max_age INTEGER,
  ADD COLUMN IF NOT EXISTS allowed_classes TEXT;

-- 3. School Program Requests: Super Admin overrides for total amount & max students
ALTER TABLE public.school_program_requests
  ADD COLUMN IF NOT EXISTS assigned_total_amount NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS max_students_override INTEGER;

-- 4. Program Students: Separate Age and Class columns
ALTER TABLE public.program_students
  ADD COLUMN IF NOT EXISTS student_age INTEGER,
  ADD COLUMN IF NOT EXISTS student_class TEXT;

-- 5. Invoices & Payments: Support project_contribution, program_id, receipt_url, pending_verification
ALTER TABLE public.invoices_and_charges
  ADD COLUMN IF NOT EXISTS program_id UUID REFERENCES public.programs(id) ON DELETE SET NULL;

ALTER TABLE public.invoices_and_charges
  DROP CONSTRAINT IF EXISTS invoices_and_charges_charge_type_check;
ALTER TABLE public.invoices_and_charges
  ADD CONSTRAINT invoices_and_charges_charge_type_check CHECK (
    charge_type IN ('joining', 'id_card', 'monthly_dues', 'school_reg', 'school_annual', 'program_fee', 'project_contribution', 'fine')
  );

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS program_id UUID REFERENCES public.programs(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS receipt_url TEXT;

ALTER TABLE public.payments
  DROP CONSTRAINT IF EXISTS payments_status_check;
ALTER TABLE public.payments
  ADD CONSTRAINT payments_status_check CHECK (status IN ('pending_verification', 'recorded', 'reversed'));

-- Allow approved schools to update their own school profile
CREATE POLICY "School updates own profile"
  ON public.schools FOR UPDATE
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Allow approved schools to upload payment receipts
CREATE POLICY "School can submit payment receipt"
  ON public.payments FOR INSERT
  WITH CHECK (payer_type = 'school' AND school_id = public.current_school_id());
