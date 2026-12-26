-- Phase 13: Support 'other_fee' in invoices_and_charges
ALTER TABLE public.invoices_and_charges
  DROP CONSTRAINT IF EXISTS invoices_and_charges_charge_type_check;

ALTER TABLE public.invoices_and_charges
  ADD CONSTRAINT invoices_and_charges_charge_type_check CHECK (
    charge_type IN (
      'joining', 'id_card', 'monthly_dues', 'school_reg', 'school_annual',
      'program_fee', 'project_contribution', 'fine', 'other_fee'
    )
  );
