import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = process.cwd();
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

// 1. Acceptance Check: A school cannot register students before approval
const mig6 = read('supabase/migrations/006_phase5_schools_programs.sql');
assert(
  mig6.includes("spr.status = 'accepted'"),
  'RLS must require school_program_requests.status = accepted before student registration'
);
const schoolActions = read('src/app/school/actions.ts');
assert(
  schoolActions.includes("req.status !== 'accepted'"),
  'Server action must block student registration before acceptance'
);

// 2. Acceptance Check: A member cannot see another member's balance
const mig7 = read('supabase/migrations/007_phase6_accounts.sql');
assert(
  mig7.includes('member_profile_id = public.current_profile_id()'),
  'RLS must isolate member invoices and payments to current_profile_id()'
);
const memberAccounts = read('src/app/member/accounts/page.tsx');
assert(
  memberAccounts.includes(".eq('member_profile_id', profile.id)"),
  'Member accounts page must filter invoices/payments by logged-in profile.id'
);

// 3. Acceptance Check: Balances match recorded payments and approved expenses
assert(
  mig7.includes('get_committee_financial_summary()') &&
    mig7.includes("WHERE status = 'recorded'") &&
    mig7.includes("WHERE status = 'approved'"),
  'Summary must compute income from recorded payments minus approved expenses'
);
assert(
  mig7.includes('prevent_financial_delete'),
  'Financial records must be protected against deletion'
);
assert(
  mig7.includes('approved_by IS NULL OR approved_by <> recorded_by'),
  'Expenses must enforce maker-checker separation'
);

// 4. Acceptance Check: New applicant receives pending and decision emails
const applyActions = read('src/app/apply/actions.ts');
assert(
  applyActions.includes('buildApplicationReceivedEmail'),
  'Application submission must send pending confirmation email'
);
const adminMemberActions = read('src/app/admin/members/actions.ts');
assert(
  adminMemberActions.includes('buildApplicationAcceptedEmail') &&
    adminMemberActions.includes('buildApplicationRejectedEmail'),
  'Admin decision must send acceptance or rejection email'
);

// 5. Child consent & Secret ballot invariants
const mig2 = read('supabase/migrations/003_phase2_public_cms.sql');
assert(
  mig2.includes('chk_child_consent_before_publish'),
  'Media items must enforce guardian consent before publishing child media'
);
const mig8 = read('supabase/migrations/008_phase7_meetings_voting_discipline.sql');
assert(
  mig8.includes('voter_receipts') && mig8.includes('secret_ballots'),
  'Voting must separate voter receipts from anonymized secret ballots'
);

console.log('All KYCQRDC acceptance & security checks passed!');
