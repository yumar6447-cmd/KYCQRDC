'use server';

import crypto from 'crypto';
import { revalidatePath } from 'next/cache';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { writeAuditLog } from '@/lib/auth/audit';
import { sendInterviewEmails } from '@/lib/interviews/reminders';

async function requireSuperAdmin() {
  if (!isSupabaseConfigured()) return null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, role_type')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!profile || profile.role_type !== 'super_admin') return null;
  return { user, profile, supabase };
}

export interface InterviewActionState {
  success?: string;
  error?: string;
}

export async function toggleInterviewRequiredAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  if (!ctx || !admin) return;

  const enabled = String(formData.get('enabled') ?? '') === 'true';
  await admin.from('system_settings').upsert(
    {
      key: 'interview_required_before_approval',
      value: { enabled },
      category: 'rules',
      description: 'Require completed interview before Super Admin can approve a new member application',
      is_public: false,
      updated_by: ctx.profile.id,
    },
    { onConflict: 'key' }
  );

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: 'toggle_interview_required',
    targetTable: 'system_settings',
    targetId: 'interview_required_before_approval',
    newData: { enabled },
  });

  revalidatePath('/admin/interviews');
  revalidatePath('/admin/members');
}

export async function scheduleInterviewAction(
  _prev: InterviewActionState,
  formData: FormData
): Promise<InterviewActionState> {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  if (!ctx || !admin) return { error: 'Unauthorized or database not configured.' };

  const applicationId = String(formData.get('application_id') ?? '');
  const scheduledAtRaw = String(formData.get('scheduled_at') ?? '').trim();
  const venueOrLink = String(formData.get('venue_or_link') ?? '').trim();
  const isOnline = formData.get('is_online') === 'on';
  const whatToBring = String(formData.get('what_to_bring') ?? '').trim();
  const contactPerson = String(formData.get('contact_person') ?? '').trim();
  const contactPhone = String(formData.get('contact_phone') ?? '').trim();
  const panelIds = formData.getAll('panel_member_ids').map((v) => String(v)).filter(Boolean);

  if (!applicationId || !scheduledAtRaw || !venueOrLink) {
    return { error: 'Please select an applicant, date/time, and venue or meeting link.' };
  }

  const scheduledIso = new Date(scheduledAtRaw).toISOString();

  // Prevent two active interviews at the same time slot
  const { data: conflict } = await admin
    .from('member_interviews')
    .select('id')
    .eq('scheduled_at', scheduledIso)
    .eq('status', 'scheduled')
    .maybeSingle();

  if (conflict) {
    return { error: 'Another interview is already scheduled at this exact date and time. Please choose another slot.' };
  }

  const { data: app } = await admin
    .from('member_applications')
    .select('*')
    .eq('id', applicationId)
    .maybeSingle();
  if (!app) return { error: 'Application not found.' };

  const token = crypto.randomBytes(24).toString('hex');

  const { data: inserted, error } = await admin
    .from('member_interviews')
    .insert({
      application_id: applicationId,
      scheduled_at: scheduledIso,
      venue_or_link: venueOrLink,
      is_online: isOnline,
      what_to_bring: whatToBring || null,
      contact_person: contactPerson || null,
      contact_phone: contactPhone || null,
      panel_member_ids: panelIds,
      applicant_token: token,
      status: 'scheduled',
      created_by: ctx.profile.id,
    })
    .select('id')
    .single();

  if (error || !inserted) {
    return { error: error?.message ?? 'Could not schedule interview (time slot may already be taken).' };
  }

  await admin
    .from('member_applications')
    .update({ status: 'interview_scheduled' })
    .eq('id', applicationId);

  await sendInterviewEmails({
    applicantName: app.full_name,
    applicantEmail: app.email,
    isUnder18: Boolean(app.is_under_18),
    guardianName: app.guardian_name,
    guardianEmail: app.guardian_email,
    scheduledAt: scheduledIso,
    venueOrLink,
    isOnline,
    whatToBring,
    contactPerson,
    contactPhone,
    applicantToken: token,
  });

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: 'schedule_member_interview',
    targetTable: 'member_interviews',
    targetId: inserted.id,
    newData: { applicationId, scheduledAt: scheduledIso, panelCount: panelIds.length },
  });

  revalidatePath('/admin/interviews');
  revalidatePath('/admin/members');
  revalidatePath('/member/interviews');
  revalidatePath('/executive/interviews');
  return { success: `Interview scheduled and emailed to ${app.full_name}.` };
}

export async function rescheduleInterviewAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  if (!ctx || !admin) return;

  const interviewId = String(formData.get('interview_id') ?? '');
  const scheduledAtRaw = String(formData.get('scheduled_at') ?? '').trim();
  const venueOrLink = String(formData.get('venue_or_link') ?? '').trim();
  if (!interviewId || !scheduledAtRaw || !venueOrLink) return;

  const scheduledIso = new Date(scheduledAtRaw).toISOString();

  const { data: conflict } = await admin
    .from('member_interviews')
    .select('id')
    .eq('scheduled_at', scheduledIso)
    .eq('status', 'scheduled')
    .neq('id', interviewId)
    .maybeSingle();

  if (conflict) return;

  const { data: updated } = await admin
    .from('member_interviews')
    .update({
      scheduled_at: scheduledIso,
      venue_or_link: venueOrLink,
      applicant_response: 'pending',
      reschedule_reason: null,
      requested_time_note: null,
      reminder_24h_sent_at: null,
      reminder_day_sent_at: null,
    })
    .eq('id', interviewId)
    .select('*, member_applications ( full_name, email, is_under_18, guardian_name, guardian_email )')
    .single();

  if (updated) {
    const app = updated.member_applications as {
      full_name: string;
      email: string;
      is_under_18: boolean;
      guardian_name?: string | null;
      guardian_email?: string | null;
    } | null;

    if (app) {
      await sendInterviewEmails({
        applicantName: app.full_name,
        applicantEmail: app.email,
        isUnder18: Boolean(app.is_under_18),
        guardianName: app.guardian_name,
        guardianEmail: app.guardian_email,
        scheduledAt: scheduledIso,
        venueOrLink,
        isOnline: Boolean(updated.is_online),
        whatToBring: updated.what_to_bring,
        contactPerson: updated.contact_person,
        contactPhone: updated.contact_phone,
        applicantToken: updated.applicant_token,
        subjectPrefix: 'Rescheduled: KYCQRDC Membership Interview',
        introLine: 'Your KYCQRDC membership interview has been rescheduled. Please see the updated details below:',
      });
    }

    await writeAuditLog({
      actorUserId: ctx.user.id,
      actorProfileId: ctx.profile.id,
      action: 'reschedule_member_interview',
      targetTable: 'member_interviews',
      targetId: interviewId,
      newData: { scheduledAt: scheduledIso, venueOrLink },
    });
  }

  revalidatePath('/admin/interviews');
  revalidatePath('/member/interviews');
  revalidatePath('/executive/interviews');
}

export async function recordInterviewOutcomeAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  if (!ctx || !admin) return;

  const interviewId = String(formData.get('interview_id') ?? '');
  const applicationId = String(formData.get('application_id') ?? '');
  const outcome = String(formData.get('outcome') ?? '');
  const outcomeNotes = String(formData.get('outcome_notes') ?? '').trim();

  if (!interviewId || !['recommended', 'not_recommended', 'needs_follow_up'].includes(outcome)) {
    return;
  }

  await admin
    .from('member_interviews')
    .update({
      status: 'completed',
      outcome,
      outcome_notes: outcomeNotes || null,
    })
    .eq('id', interviewId);

  if (applicationId) {
    await admin
      .from('member_applications')
      .update({ status: 'interview_completed' })
      .eq('id', applicationId);
  }

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: 'record_interview_outcome',
    targetTable: 'member_interviews',
    targetId: interviewId,
    newData: { outcome },
  });

  revalidatePath('/admin/interviews');
  revalidatePath('/admin/members');
  revalidatePath('/member/interviews');
  revalidatePath('/executive/interviews');
}
