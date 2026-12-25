'use server';

import { revalidatePath } from 'next/cache';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';

export async function submitSubCommitteeReportAction(formData: FormData) {
  if (!isSupabaseConfigured()) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { data: profile } = await supabase
    .from('profiles')
    .select('id')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!profile) return;

  const subCommitteeId = String(formData.get('sub_committee_id') ?? '');
  const title = String(formData.get('title') ?? '').trim();
  const content = String(formData.get('content') ?? '').trim();
  if (!subCommitteeId || !title || !content) return;

  await supabase.from('sub_committee_reports').insert({
    sub_committee_id: subCommitteeId,
    author_id: profile.id,
    title,
    content,
    status: 'submitted',
  });

  revalidatePath('/executive/sub-committees');
}
