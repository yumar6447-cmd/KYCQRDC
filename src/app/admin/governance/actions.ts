'use server';

import { revalidatePath } from 'next/cache';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/email/resend';

async function getActor() {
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
  if (!profile) return null;

  return { user, profile, supabase };
}

export async function scheduleMeetingAction(formData: FormData) {
  const ctx = await getActor();
  if (!ctx) return;

  const title = String(formData.get('title') ?? '').trim();
  const meetingType = String(formData.get('meeting_type') ?? 'regular');
  const mode = String(formData.get('mode') ?? 'physical');
  const scheduledAt = String(formData.get('scheduled_at') ?? '');
  const agenda = String(formData.get('agenda') ?? '').trim();
  const sendAgendaEmail = formData.get('send_agenda_email') === 'on';

  if (!title || !scheduledAt || !agenda) return;

  const roomName = mode !== 'physical' ? `kycqrdc-${Date.now().toString(36)}` : null;

  const { data: meeting } = await ctx.supabase
    .from('meetings')
    .insert({
      title,
      meeting_type: meetingType,
      mode,
      livekit_room_name: roomName,
      scheduled_at: scheduledAt,
      agenda,
      agenda_sent_at: sendAgendaEmail ? new Date().toISOString() : null,
      created_by: ctx.profile.id,
    })
    .select('id')
    .single();

  if (meeting) {
    // Invite all active members by default
    const { data: activeMembers } = await ctx.supabase
      .from('profiles')
      .select('id, email')
      .eq('status', 'active');

    if (activeMembers && activeMembers.length > 0) {
      await ctx.supabase.from('meeting_invitations').insert(
        activeMembers.map((m) => ({ meeting_id: meeting.id, profile_id: m.id }))
      );

      if (sendAgendaEmail) {
        for (const m of activeMembers.slice(0, 50)) {
          await sendEmail({
            to: m.email,
            subject: `Meeting Agenda: ${title}`,
            html: `<p><strong>${title}</strong> (${new Date(scheduledAt).toLocaleString()})</p><p>${agenda}</p>`,
          });
        }
      }
    }
  }

  revalidatePath('/admin/governance');
  revalidatePath('/member/meetings');
}

export async function recordAttendanceAction(formData: FormData) {
  const ctx = await getActor();
  if (!ctx) return;

  const meetingId = String(formData.get('meeting_id') ?? '');
  const profileId = String(formData.get('profile_id') ?? '');
  const status = String(formData.get('status') ?? 'present');
  const excuseReason = String(formData.get('excuse_reason') ?? '').trim();

  if (!meetingId || !profileId) return;

  const { data: meeting } = await ctx.supabase
    .from('meetings')
    .select('meeting_type')
    .eq('id', meetingId)
    .maybeSingle();

  let proposedFine = 0;
  let fineStatus = 'none';
  if (status === 'late') {
    proposedFine = 100;
    fineStatus = 'proposed';
  } else if (status === 'absent_unexcused') {
    proposedFine = meeting?.meeting_type === 'agm' ? 1000 : 300;
    fineStatus = 'proposed';
  }

  await ctx.supabase.from('meeting_attendance').upsert(
    {
      meeting_id: meetingId,
      profile_id: profileId,
      status,
      excuse_reason: excuseReason || null,
      proposed_fine_amount: proposedFine,
      fine_status: fineStatus,
    },
    { onConflict: 'meeting_id,profile_id' }
  );

  // Check if member has >= 3 unexcused absences -> flag for Discipline review (person decides)
  if (status === 'absent_unexcused') {
    const { count } = await ctx.supabase
      .from('meeting_attendance')
      .select('*', { count: 'exact', head: true })
      .eq('profile_id', profileId)
      .eq('status', 'absent_unexcused');

    if ((count ?? 0) >= 3) {
      await ctx.supabase.from('discipline_cases').insert({
        profile_id: profileId,
        source: 'system_attendance_flag',
        offence_type: 'Three Unexcused Absences',
        description: `Member reached ${count} unexcused meeting absences. Flagged for Discipline officer decision.`,
        proposed_fine_amount: proposedFine,
        status: 'flagged',
      });
    }
  }

  revalidatePath('/admin/governance');
  revalidatePath('/member/meetings');
  revalidatePath('/member/discipline');
}

export async function decideDisciplineCaseAction(formData: FormData) {
  const ctx = await getActor();
  if (!ctx) return;

  const caseId = String(formData.get('case_id') ?? '');
  const actionTaken = String(formData.get('action_taken') ?? 'warning_1');
  if (!caseId) return;

  await ctx.supabase
    .from('discipline_cases')
    .update({
      action_taken: actionTaken,
      decided_by: ctx.profile.id,
      status: 'resolved',
    })
    .eq('id', caseId);

  revalidatePath('/admin/governance');
  revalidatePath('/member/discipline');
}

export async function moderateQaAction(formData: FormData) {
  const ctx = await getActor();
  if (!ctx) return;

  const threadId = String(formData.get('thread_id') ?? '');
  const status = String(formData.get('status') ?? 'approved');
  if (!threadId || !['approved', 'hidden'].includes(status)) return;

  await ctx.supabase.from('qa_threads').update({ status }).eq('id', threadId);
  revalidatePath('/admin/governance');
  revalidatePath('/member/qa');
}

export async function decideMemberRequestAction(formData: FormData) {
  const ctx = await getActor();
  if (!ctx) return;

  const requestId = String(formData.get('request_id') ?? '');
  const status = String(formData.get('status') ?? 'approved');
  const notes = String(formData.get('reviewer_notes') ?? '').trim();
  if (!requestId || !['approved', 'rejected'].includes(status)) return;

  await ctx.supabase
    .from('member_requests')
    .update({ status, reviewer_notes: notes || null, reviewed_by: ctx.profile.id })
    .eq('id', requestId);

  revalidatePath('/admin/governance');
  revalidatePath('/member/requests');
}

export async function createElectionAction(formData: FormData) {
  const ctx = await getActor();
  if (!ctx) return;

  const title = String(formData.get('title') ?? '').trim();
  const electionType = String(formData.get('election_type') ?? 'office_election');
  const optionsRaw = String(formData.get('options') ?? '').trim();
  const endsAt = String(formData.get('ends_at') ?? '');

  if (!title || !optionsRaw || !endsAt) return;

  const { data: election } = await ctx.supabase
    .from('elections')
    .insert({
      title,
      election_type: electionType,
      starts_at: new Date().toISOString(),
      ends_at: endsAt,
      is_active: true,
      created_by: ctx.profile.id,
    })
    .select('id')
    .single();

  if (election) {
    const labels = optionsRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (labels.length > 0) {
      await ctx.supabase.from('election_options').insert(
        labels.map((label) => ({ election_id: election.id, label }))
      );
    }
  }

  revalidatePath('/admin/governance');
  revalidatePath('/member/voting');
}


export async function closeElectionAction(formData: FormData) {
  const ctx = await getActor();
  if (!ctx || ctx.profile.role_type !== 'super_admin') return;

  const electionId = String(formData.get('election_id') ?? '');
  if (!electionId) return;

  const db = createAdminClient() ?? ctx.supabase;
  await db
    .from('elections')
    .update({ is_active: false })
    .eq('id', electionId);

  revalidatePath('/admin/governance');
  revalidatePath('/member/voting');
  revalidatePath('/executive/voting');
}

export async function togglePublishElectionAction(formData: FormData) {
  const ctx = await getActor();
  if (!ctx || ctx.profile.role_type !== 'super_admin') return;

  const electionId = String(formData.get('election_id') ?? '');
  const publish = String(formData.get('publish') ?? '') === 'true';
  if (!electionId) return;

  const db = createAdminClient() ?? ctx.supabase;
  await db
    .from('elections')
    .update({ is_published: publish })
    .eq('id', electionId);

  revalidatePath('/admin/governance');
  revalidatePath('/member/voting');
  revalidatePath('/executive/voting');
}

export async function archiveElectionAction(formData: FormData) {
  const ctx = await getActor();
  if (!ctx || ctx.profile.role_type !== 'super_admin') return;

  const electionId = String(formData.get('election_id') ?? '');
  if (!electionId) return;

  const db = createAdminClient() ?? ctx.supabase;
  await db
    .from('elections')
    .update({
      is_archived: true,
      is_published: false,
      is_active: false,
      archived_at: new Date().toISOString(),
    })
    .eq('id', electionId);

  revalidatePath('/admin/governance');
  revalidatePath('/member/voting');
  revalidatePath('/executive/voting');
}

export async function restoreElectionAction(formData: FormData) {
  const ctx = await getActor();
  if (!ctx || ctx.profile.role_type !== 'super_admin') return;

  const electionId = String(formData.get('election_id') ?? '');
  if (!electionId) return;

  const db = createAdminClient() ?? ctx.supabase;
  await db
    .from('elections')
    .update({
      is_archived: false,
      archived_at: null,
    })
    .eq('id', electionId);

  revalidatePath('/admin/governance');
  revalidatePath('/member/voting');
  revalidatePath('/executive/voting');
}

export async function permanentDeleteElectionAction(formData: FormData) {
  const ctx = await getActor();
  if (!ctx || ctx.profile.role_type !== 'super_admin') return;

  const electionId = String(formData.get('election_id') ?? '');
  if (!electionId) return;

  const db = createAdminClient() ?? ctx.supabase;
  const [{ count: receiptCount }, { count: ballotCount }] = await Promise.all([
    db.from('voter_receipts').select('id', { count: 'exact', head: true }).eq('election_id', electionId),
    db.from('secret_ballots').select('id', { count: 'exact', head: true }).eq('election_id', electionId),
  ]);

  if ((receiptCount ?? 0) === 0 && (ballotCount ?? 0) === 0) {
    await db.from('elections').delete().eq('id', electionId);
  }

  revalidatePath('/admin/governance');
  revalidatePath('/member/voting');
  revalidatePath('/executive/voting');
}
