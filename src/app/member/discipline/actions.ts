'use server';

import { revalidatePath } from 'next/cache';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';

export async function respondDisciplineCaseAction(formData: FormData) {
  if (!isSupabaseConfigured()) return;
  const supabase = await createClient();
  const caseId = String(formData.get('case_id') ?? '');
  const response = String(formData.get('member_response') ?? '').trim();
  const remorse = String(formData.get('remorse_statement') ?? '').trim();
  if (!caseId || !response) return;

  await supabase
    .from('discipline_cases')
    .update({
      member_response: response,
      remorse_statement: remorse || null,
      status: 'appealed',
    })
    .eq('id', caseId);

  revalidatePath('/member/discipline');
}
