import { Suspense } from 'react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { SchoolRegisterForm, type ProgramOption } from './SchoolRegisterForm';

async function SchoolRegisterContent() {
  let programs: ProgramOption[] = [];

  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    const { data } = await supabase
      .from('programs')
      .select('id, title_en, program_type, base_fee, school_discount_pct')
      .eq('is_published', true)
      .order('start_date', { ascending: true });
    programs = (data ?? []) as ProgramOption[];
  }

  return <SchoolRegisterForm programs={programs} />;
}

export default function SchoolRegisterPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <SchoolRegisterContent />
    </Suspense>
  );
}
