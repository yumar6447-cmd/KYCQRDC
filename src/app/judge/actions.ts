'use server';

import { revalidatePath } from 'next/cache';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { writeAuditLog } from '@/lib/auth/audit';

export async function submitJudgeScoresAction(formData: FormData) {
  if (!isSupabaseConfigured()) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, role_type')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!profile) return;

  const studentId = String(formData.get('student_id') ?? '');
  const programId = String(formData.get('program_id') ?? '');
  const tieBreakScore = Math.max(Number(formData.get('tie_break_score') ?? 0) || 0, 0);
  const correctionReason = String(formData.get('correction_reason') ?? '').trim();
  if (!studentId || !programId) return;

  const db = createAdminClient() ?? supabase;

  const { data: student } = await db
    .from('program_students')
    .select('id, program_id, subject_id')
    .eq('id', studentId)
    .eq('program_id', programId)
    .maybeSingle();

  if (!student || !student.subject_id) return;

  // Enforce judge assignment on server
  if (profile.role_type !== 'super_admin') {
    const { data: assignment } = await db
      .from('musabaqa_judge_assignments')
      .select('id')
      .eq('program_id', programId)
      .eq('subject_id', student.subject_id)
      .eq('judge_profile_id', profile.id)
      .maybeSingle();
    if (!assignment) return;
  }

  const { data: criteria } = await db
    .from('musabaqa_criteria')
    .select('id, max_marks, subject_id')
    .eq('program_id', programId);

  const applicableCriteria = (criteria ?? []).filter(
    (c) => !c.subject_id || c.subject_id === student.subject_id
  );

  const { data: existingEntries } = await db
    .from('musabaqa_score_entries')
    .select('id, criterion_id, score, is_locked')
    .eq('student_id', studentId)
    .eq('judge_profile_id', profile.id);

  const hasLocked = (existingEntries ?? []).some((e) => e.is_locked);
  if (hasLocked && !correctionReason) {
    return;
  }

  const nowIso = new Date().toISOString();

  for (const crit of applicableCriteria) {
    const rawVal = Number(formData.get(`criterion_${crit.id}`) ?? 0);
    const maxMarks = Number(crit.max_marks ?? 100);
    const clampedScore = Math.min(Math.max(Number.isFinite(rawVal) ? rawVal : 0, 0), maxMarks);

    const existing = (existingEntries ?? []).find((e) => e.criterion_id === crit.id);
    if (existing) {
      const oldScore = Number(existing.score ?? 0);
      await db
        .from('musabaqa_score_entries')
        .update({
          score: clampedScore,
          tie_break_score: tieBreakScore,
          is_locked: true,
          locked_at: nowIso,
        })
        .eq('id', existing.id);

      if (existing.is_locked && oldScore !== clampedScore) {
        await db.from('musabaqa_score_audit').insert({
          entry_id: existing.id,
          student_id: studentId,
          criterion_id: crit.id,
          edited_by: profile.id,
          old_score: oldScore,
          new_score: clampedScore,
          reason: correctionReason,
        });

        await writeAuditLog({
          actorUserId: user.id,
          actorProfileId: profile.id,
          action: 'correct_locked_musabaqa_score',
          targetTable: 'musabaqa_score_entries',
          targetId: existing.id,
          reason: correctionReason,
        });
      }
    } else {
      await db.from('musabaqa_score_entries').insert({
        program_id: programId,
        student_id: studentId,
        criterion_id: crit.id,
        judge_profile_id: profile.id,
        score: clampedScore,
        tie_break_score: tieBreakScore,
        is_locked: true,
        locked_at: nowIso,
      });
    }
  }

  revalidatePath('/judge');
  revalidatePath('/admin/musabaqa');
  revalidatePath(`/scoreboard/${programId}`);
}
