import { Suspense } from 'react';
import Link from 'next/link';
import { connection } from 'next/server';
import { Lock } from 'lucide-react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAgreementToken } from '@/lib/auth/agreement';
import { checkSchoolRegistrationAvailability, getAgreementConfig } from '@/lib/registration/controls';
import { SchoolRegisterForm, type ProgramOption } from './SchoolRegisterForm';

async function SchoolRegisterContent() {
  await connection();
  const [availability, agreement] = await Promise.all([
    checkSchoolRegistrationAvailability(),
    getAgreementConfig('school'),
  ]);

  if (!availability.allowed) {
    return (
      <div className="min-h-screen bg-[var(--surface-muted)] px-4 py-12 flex items-center justify-center">
        <div className="max-w-md w-full rounded-2xl border border-amber-200 bg-white p-8 text-center space-y-4 shadow-xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">School Registration Closed</h1>
          <p className="text-sm text-slate-600">{availability.reason}</p>
          <Link
            href="/"
            className="inline-block rounded-xl bg-[var(--brand-green)] px-5 py-2.5 text-sm font-semibold text-white"
          >
            Return Home
          </Link>
        </div>
      </div>
    );
  }

  let programs: ProgramOption[] = [];
  let programFeeDefault = 5000;
  let studentFeeDefault = 2000;

  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    const [{ data: progs }, { data: settings }] = await Promise.all([
      supabase
        .from('programs')
        .select('id, title_en, program_type, base_fee, is_archived')
        .eq('is_published', true)
        .order('start_date', { ascending: true }),
      supabase
        .from('system_settings')
        .select('key, value')
        .in('key', ['fee_school_program_default', 'fee_school_student_default']),
    ]);

    programs = ((progs ?? []) as (ProgramOption & { is_archived?: boolean })[]).filter(
      (p) => !p.is_archived
    );
    const pFee = (settings?.find((s) => s.key === 'fee_school_program_default')?.value as { amount?: number } | undefined)?.amount;
    const sFee = (settings?.find((s) => s.key === 'fee_school_student_default')?.value as { amount?: number } | undefined)?.amount;
    if (pFee !== undefined) programFeeDefault = Number(pFee);
    if (sFee !== undefined) studentFeeDefault = Number(sFee);
  }

  const agreementToken = createAgreementToken('school', agreement.version, new Date().toISOString());

  return (
    <SchoolRegisterForm
      programs={programs}
      programFeeDefault={programFeeDefault}
      studentFeeDefault={studentFeeDefault}
      agreementTitle={agreement.title}
      agreementBody={agreement.body}
      agreementVersion={agreement.version}
      agreementToken={agreementToken}
    />
  );
}

export default function SchoolRegisterPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <SchoolRegisterContent />
    </Suspense>
  );
}
