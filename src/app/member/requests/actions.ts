'use server';

import { revalidatePath } from 'next/cache';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';

export async function submitMemberRequestAction(formData: FormData) {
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

  const subject = String(formData.get('subject') ?? '').trim();
  const details = String(formData.get('details') ?? '').trim();
  if (!subject || !details) return;

  await supabase.from('member_requests').insert({
    profile_id: profile.id,
    subject,
    details,
    status: 'submitted',
  });

  revalidatePath('/member/requests');
}
