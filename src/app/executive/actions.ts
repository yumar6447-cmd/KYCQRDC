'use server';

import { revalidatePath } from 'next/cache';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';

export async function saveExecutiveReportAction(formData: FormData) {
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

  const officeId = String(formData.get('office_id') ?? '');
  const title = String(formData.get('title') ?? '').trim();
  const period = String(formData.get('period') ?? '').trim();
  const content = String(formData.get('content') ?? '').trim();
  const actionType = String(formData.get('action_type') ?? 'draft');
  const isAnnual = formData.get('is_annual_report') === 'on';

  if (!officeId || !title || !period || !content) return;

  const status = actionType === 'submit' ? 'submitted' : 'draft';
  const sharedWithMembers = isAnnual && status === 'submitted';

  await supabase.from('executive_reports').insert({
    author_id: profile.id,
    office_id: officeId,
    title,
    period,
    is_annual_report: isAnnual,
    content,
    status,
    shared_with_members: sharedWithMembers,
  });

  revalidatePath('/executive');
  revalidatePath('/member/reports');
}

export async function updateTaskStatusAction(formData: FormData) {
  if (!isSupabaseConfigured()) return;
  const supabase = await createClient();
  const taskId = String(formData.get('task_id') ?? '');
  const status = String(formData.get('status') ?? '');

  if (!taskId || !['pending', 'in_progress', 'completed'].includes(status)) return;

  await supabase.from('tasks').update({ status }).eq('id', taskId);
  revalidatePath('/executive');
}
