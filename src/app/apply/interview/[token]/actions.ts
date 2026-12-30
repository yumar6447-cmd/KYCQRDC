'use server';

import { revalidatePath } from 'next/cache';
import { isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

export interface ApplicantInterviewState {
  success?: string;
  error?: string;
}

export async function respondToInterviewAction(
  _prev: ApplicantInterviewState,
  formData: FormData
): Promise<ApplicantInterviewState> {
  if (!isSupabaseConfigured()) return { error: 'System not configured.' };
  const admin = createAdminClient();
  if (!admin) return { error: 'Database unavailable.' };

  const token = String(formData.get('token') ?? '').trim();
  const response = String(formData.get('response') ?? '').trim();
  const reason = String(formData.get('reschedule_reason') ?? '').trim();
  const requestedTime = String(formData.get('requested_time_note') ?? '').trim();

  if (!token || !['confirmed', 'reschedule_requested'].includes(response)) {
    return { error: 'Invalid response.' };
  }
  if (response === 'reschedule_requested' && !reason) {
    return { error: 'Please provide a reason for requesting a new time.' };
  }

  const { data: interview } = await admin
    .from('member_interviews')
    .select('id, status')
    .eq('applicant_token', token)
    .maybeSingle();

  if (!interview) return { error: 'Interview invitation not found.' };
  if (interview.status !== 'scheduled') {
    return { error: 'This interview has already been completed or cancelled.' };
  }

  await admin
    .from('member_interviews')
    .update({
      applicant_response: response,
      reschedule_reason: response === 'reschedule_requested' ? reason : null,
      requested_time_note: response === 'reschedule_requested' ? requestedTime || null : null,
    })
    .eq('id', interview.id);

  revalidatePath(`/apply/interview/${token}`);
  revalidatePath('/admin/interviews');

  return {
    success:
      response === 'confirmed'
        ? 'Thank you! Your interview attendance has been confirmed.'
        : 'Your reschedule request has been sent to Super Admin. You will receive a new email once rescheduled.',
  };
}
