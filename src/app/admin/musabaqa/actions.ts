'use server';

import { revalidatePath } from 'next/cache';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { writeAuditLog } from '@/lib/auth/audit';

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

export async function addCriterionAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  if (!ctx) return;

  const programId = String(formData.get('program_id') ?? '');
  const subjectId = String(formData.get('subject_id') ?? '').trim();
  const titleEn = String(formData.get('title_en') ?? '').trim();
  const titleHa = String(formData.get('title_ha') ?? '').trim();
  const maxMarks = Number(formData.get('max_marks') ?? 0);
  if (!programId || !titleEn || !Number.isFinite(maxMarks) || maxMarks <= 0) return;

  const db = createAdminClient() ?? ctx.supabase;
  await db.from('musabaqa_criteria').insert({
    program_id: programId,
    subject_id: subjectId || null,
    title_en: titleEn,
    title_ha: titleHa || null,
    max_marks: maxMarks,
  });

  revalidatePath('/admin/musabaqa');
  revalidatePath('/judge');
  revalidatePath(`/scoreboard/${programId}`);
}

export async function removeCriterionAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  if (!ctx) return;

  const criterionId = String(formData.get('criterion_id') ?? '');
  const programId = String(formData.get('program_id') ?? '');
  if (!criterionId) return;

  const db = createAdminClient() ?? ctx.supabase;
  await db.from('musabaqa_criteria').delete().eq('id', criterionId);

  revalidatePath('/admin/musabaqa');
  revalidatePath('/judge');
  if (programId) revalidatePath(`/scoreboard/${programId}`);
}

export async function assignJudgeAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  if (!ctx) return;

  const programId = String(formData.get('program_id') ?? '');
  const subjectId = String(formData.get('subject_id') ?? '');
  const judgeProfileId = String(formData.get('judge_profile_id') ?? '');
  if (!programId || !subjectId || !judgeProfileId) return;

  const db = createAdminClient() ?? ctx.supabase;
  await db.from('musabaqa_judge_assignments').upsert(
    {
      program_id: programId,
      subject_id: subjectId,
      judge_profile_id: judgeProfileId,
    },
    { onConflict: 'program_id,subject_id,judge_profile_id' }
  );

  revalidatePath('/admin/musabaqa');
  revalidatePath('/judge');
  revalidatePath('/member');
  revalidatePath('/executive');
}

export async function removeJudgeAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  if (!ctx) return;

  const assignmentId = String(formData.get('assignment_id') ?? '');
  if (!assignmentId) return;

  const db = createAdminClient() ?? ctx.supabase;
  await db.from('musabaqa_judge_assignments').delete().eq('id', assignmentId);

  revalidatePath('/admin/musabaqa');
  revalidatePath('/judge');
  revalidatePath('/member');
  revalidatePath('/executive');
}

export async function toggleRankingsReleaseAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  if (!ctx) return;

  const programId = String(formData.get('program_id') ?? '');
  const release = String(formData.get('release') ?? '') === 'true';
  if (!programId) return;

  const db = createAdminClient() ?? ctx.supabase;
  await db
    .from('programs')
    .update({ rankings_released: release })
    .eq('id', programId);

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: release ? 'release_musabaqa_rankings' : 'hide_musabaqa_rankings',
    targetTable: 'programs',
    targetId: programId,
  });

  revalidatePath('/admin/musabaqa');
  revalidatePath(`/scoreboard/${programId}`);
}
