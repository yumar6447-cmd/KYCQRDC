import { Suspense } from 'react';
import { connection } from 'next/server';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { SchoolRegisterForm, type ProgramOption } from './SchoolRegisterForm';

async function SchoolRegisterContent() {
  let programs: ProgramOption[] = [];
  let programFeeDefault = 5000;
  let studentFeeDefault = 2000;

  if (isSupabaseConfigured()) {
    await connection();
    const supabase = await createClient();
    const [{ data: progs }, { data: settings }] = await Promise.all([
      supabase
        .from('programs')
        .select('id, title_en, program_type, base_fee')
        .eq('is_published', true)
        .order('start_date', { ascending: true }),
      supabase
        .from('system_settings')
        .select('key, value')
        .in('key', ['fee_school_program_default', 'fee_school_student_default']),
    ]);

    programs = (progs ?? []) as ProgramOption[];
    const pFee = (settings?.find((s) => s.key === 'fee_school_program_default')?.value as { amount?: number } | undefined)?.amount;
    const sFee = (settings?.find((s) => s.key === 'fee_school_student_default')?.value as { amount?: number } | undefined)?.amount;
    if (pFee !== undefined) programFeeDefault = Number(pFee);
    if (sFee !== undefined) studentFeeDefault = Number(sFee);
  }

  return (
    <SchoolRegisterForm
      programs={programs}
      programFeeDefault={programFeeDefault}
      studentFeeDefault={studentFeeDefault}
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
