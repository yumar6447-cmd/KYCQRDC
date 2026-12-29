import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

export interface ScoreboardRow {
  studentId: string;
  studentName: string;
  schoolName: string;
  subjectId: string | null;
  subjectName: string;
  totalScore: number;
  maxPossible: number;
  tieBreakTotal: number;
  earliestSubmittedAt: string;
  rank: number | null;
  isLocked: boolean;
}

export interface ScoreboardPayload {
  program: {
    id: string;
    title_en: string;
    rankings_released: boolean;
    tie_break_rule: string;
  } | null;
  subjects: { id: string; name: string }[];
  rows: ScoreboardRow[];
}

export async function getMusabaqaScoreboard(
  programId: string,
  options?: { includeUnpublishedRanks?: boolean; subjectId?: string }
): Promise<ScoreboardPayload> {
  if (!isSupabaseConfigured() || !programId) {
    return { program: null, subjects: [], rows: [] };
  }

  const supabase = await createClient();
  const db = createAdminClient() ?? supabase;

  const [{ data: program }, { data: subjects }, { data: criteria }, { data: students }, { data: entries }] =
    await Promise.all([
      db
        .from('programs')
        .select('id, title_en, rankings_released, tie_break_rule')
        .eq('id', programId)
        .maybeSingle(),
      db
        .from('program_subjects')
        .select('id, name')
        .eq('program_id', programId)
        .order('name'),
      db
        .from('musabaqa_criteria')
        .select('id, subject_id, max_marks')
        .eq('program_id', programId),
      db
        .from('program_students')
        .select('id, student_name, subject_id, subject_name, schools ( name )')
        .eq('program_id', programId),
      db
        .from('musabaqa_score_entries')
        .select('student_id, criterion_id, judge_profile_id, score, tie_break_score, is_locked, created_at')
        .eq('program_id', programId),
    ]);

  if (!program) return { program: null, subjects: [], rows: [] };

  const showRanks = Boolean(program.rankings_released) || Boolean(options?.includeUnpublishedRanks);

  const filteredStudents = (students ?? []).filter((s) =>
    options?.subjectId ? s.subject_id === options.subjectId : true
  );

  const rows: ScoreboardRow[] = filteredStudents.map((st) => {
    const schoolObj = Array.isArray(st.schools) ? st.schools[0] : st.schools;
    const applicableCriteria = (criteria ?? []).filter(
      (c) => !c.subject_id || c.subject_id === st.subject_id
    );
    const maxPerJudge = applicableCriteria.reduce((acc, c) => acc + Number(c.max_marks ?? 0), 0);

    const stEntries = (entries ?? []).filter((e) => e.student_id === st.id);
    const judgeCount = new Set(stEntries.map((e) => e.judge_profile_id)).size;

    const totalScore = stEntries.reduce((acc, e) => acc + Number(e.score ?? 0), 0);
    const tieBreakTotal = stEntries.reduce((acc, e) => acc + Number(e.tie_break_score ?? 0), 0);
    const earliestSubmittedAt =
      stEntries.length > 0
        ? stEntries.reduce(
            (min, e) => (e.created_at < min ? e.created_at : min),
            stEntries[0].created_at
          )
        : '9999-12-31T23:59:59Z';
    const isLocked = stEntries.length > 0 && stEntries.every((e) => e.is_locked);

    return {
      studentId: st.id,
      studentName: st.student_name,
      schoolName: (schoolObj as { name?: string } | null)?.name ?? 'School',
      subjectId: st.subject_id,
      subjectName: st.subject_name,
      totalScore,
      maxPossible: maxPerJudge * Math.max(judgeCount, 1),
      tieBreakTotal,
      earliestSubmittedAt,
      rank: null,
      isLocked,
    };
  });

  if (showRanks) {
    rows.sort((a, b) => {
      if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
      if (b.tieBreakTotal !== a.tieBreakTotal) {
        return b.tieBreakTotal - a.tieBreakTotal;
      }
      return a.earliestSubmittedAt.localeCompare(b.earliestSubmittedAt);
    });
    rows.forEach((r, idx) => {
      r.rank = idx + 1;
    });
  } else {
    rows.sort((a, b) => a.studentName.localeCompare(b.studentName));
  }

  return {
    program: {
      id: program.id,
      title_en: program.title_en,
      rankings_released: Boolean(program.rankings_released),
      tie_break_rule: program.tie_break_rule ?? 'highest_tie_break_then_earliest',
    },
    subjects: (subjects ?? []) as { id: string; name: string }[],
    rows,
  };
}
