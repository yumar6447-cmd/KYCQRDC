-- Phase 17: Allow Super Admin to Edit or Remove Payments (while still logging to audit_logs)
DROP TRIGGER IF EXISTS trg_no_delete_payments ON public.payments;
