-- Phase 1 Seed Data: Executive Offices, Default Settings & Initial Translations

-- 1. Executive Offices (from Master Prompt Section 5)
INSERT INTO public.roles_and_offices (slug, name_en, duties_en, is_executive, is_finance, is_readonly_auditor, sort_order)
VALUES
  ('president', 'President', 'Leads the committee and meetings, represents it, appoints delegates, annual report', TRUE, FALSE, FALSE, 1),
  ('vice_president', 'Vice President', 'Assists and acts for the President', TRUE, FALSE, FALSE, 2),
  ('secretary', 'Secretary', 'Minutes, documents, internal communication', TRUE, FALSE, FALSE, 3),
  ('vice_secretary', 'Vice Secretary', 'Assists and stands in for the Secretary', TRUE, FALSE, FALSE, 4),
  ('treasurer', 'Treasurer', 'Keeps funds, records income and spending', TRUE, TRUE, FALSE, 5),
  ('financial_secretary', 'Financial Secretary', 'Collects dues and contributions, reports to Treasurer', TRUE, TRUE, FALSE, 6),
  ('auditor', 'Auditor', 'Checks accounts for errors or fraud (read-only, with audit notes)', TRUE, FALSE, TRUE, 7),
  ('vice_auditor', 'Vice Auditor', 'Assists and stands in for the Auditor', TRUE, FALSE, TRUE, 8),
  ('event_manager_1', 'Event Manager 1', 'Plan and run events and programs', TRUE, FALSE, FALSE, 9),
  ('event_manager_2', 'Event Manager 2', 'Plan and run events and programs', TRUE, FALSE, FALSE, 10),
  ('pro_1', 'P.R.O. 1', 'Publicity, news, meeting scheduling', TRUE, FALSE, FALSE, 11),
  ('pro_2', 'P.R.O. 2', 'Assists and stands in for P.R.O. 1', TRUE, FALSE, FALSE, 12),
  ('welfare', 'Welfare', 'Support for members in need, sickness and celebrations', TRUE, FALSE, FALSE, 13),
  ('discipline', 'Discipline', 'Records offences, warnings, fines, suspensions and appeals', TRUE, FALSE, FALSE, 14)
ON CONFLICT (slug) DO NOTHING;

-- 2. System Settings (from Master Prompt Sections 1, 5, 10, 11, 14)
INSERT INTO public.system_settings (key, value, category, description, is_public)
VALUES
  ('org_name', '{"en": "Kadaure Youth Committee for Qur''anic Recitation and Development Concept", "short": "KYCQRDC"}', 'organization', 'Committee full and short name', TRUE),
  ('org_address', '{"text": "Sarki Magaji Road, Kadaure New Millennium City, Kaduna"}', 'organization', 'Committee physical address', TRUE),
  ('bye_law_effective_date', '{"date": "2025-08-29"}', 'rules', 'Current Bye-Law effective date', TRUE),
  ('tenure_rules', '{"years": 2, "max_consecutive_terms": 2, "expiry_warning_days": 60}', 'rules', 'Executive tenure duration and limits', TRUE),
  ('fee_member_joining', '{"amount": 1500, "currency": "NGN"}', 'fees', 'Member joining fee', TRUE),
  ('fee_member_id_card', '{"amount": 1000, "currency": "NGN"}', 'fees', 'Member ID card fee', TRUE),
  ('fee_monthly_dues', '{"amount": 500, "currency": "NGN"}', 'fees', 'Monthly member dues', TRUE),
  ('fine_missed_meeting', '{"amount": 300, "currency": "NGN"}', 'fines', 'Fine for missing a regular meeting', TRUE),
  ('fine_late_meeting', '{"amount": 100, "currency": "NGN"}', 'fines', 'Fine for arriving late to a meeting', TRUE),
  ('fine_missed_agm', '{"amount": 1000, "currency": "NGN"}', 'fines', 'Fine for missing Annual General Meeting', TRUE),
  ('fine_breaking_rules', '{"amount": 1000, "currency": "NGN"}', 'fines', 'Fine for breaking committee rules', TRUE),
  ('fine_failing_duty', '{"amount": 1000, "currency": "NGN"}', 'fines', 'Fine for failing to do assigned duty', TRUE),
  ('fee_school_registration', '{"amount": 5000, "currency": "NGN"}', 'fees', 'School registration fee', TRUE),
  ('fee_school_annual', '{"amount": 2000, "currency": "NGN"}', 'fees', 'School annual fee', TRUE),
  ('school_program_discount_pct', '{"percent": 30}', 'fees', 'Discount for schools registered in the system', TRUE),
  ('paystack_enabled', '{"enabled": false}', 'integrations', 'Optional switch for Paystack online payments', FALSE),
  ('meeting_schedule_rules', '{"regular": "last_friday_monthly", "agm": "last_friday_august", "agenda_notice_hours": 24}', 'rules', 'Meeting schedule defaults', TRUE)
ON CONFLICT (key) DO NOTHING;
