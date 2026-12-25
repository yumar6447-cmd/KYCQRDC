'use server';

import { revalidatePath } from 'next/cache';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';

export async function postQuestionAction(formData: FormData) {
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

  const question = String(formData.get('question') ?? '').trim();
  if (!question) return;

  await supabase.from('qa_threads').insert({
    author_id: profile.id,
    question,
    status: 'pending',
  });

  revalidatePath('/member/qa');
}

export async function postReplyAction(formData: FormData) {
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

  const threadId = String(formData.get('thread_id') ?? '');
  const replyText = String(formData.get('reply_text') ?? '').trim();
  if (!threadId || !replyText) return;

  await supabase.from('qa_replies').insert({
    thread_id: threadId,
    author_id: profile.id,
    reply_text: replyText,
    status: 'approved',
  });

  revalidatePath('/member/qa');
}
