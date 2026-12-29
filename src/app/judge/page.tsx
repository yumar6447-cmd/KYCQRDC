import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { Lock, CheckCircle2 } from 'lucide-react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getLocaleContext } from '@/lib/i18n/server';
import { PortalShell } from '@/components/PortalShell';
import { submitJudgeScoresAction } from './actions';

async function JudgeContent() {
  if (!isSupabaseConfigured()) redirect('/login');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const [{ data: profile }, { locale }] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, full_name, membership_no, role_type')
      .eq('user_id', user.id)
      .maybeSingle(),
    getLocaleContext(),
  ]);
  if (!profile) redirect('/login');

  const isHa = locale === 'ha';
  const db = createAdminClient() ?? supabase;

  const { data: assignments } = await db
    .from('musabaqa_judge_assignments')
    .select('program_id, subject_id, programs ( id, title_en ), program_subjects ( id, name )')
    .eq('judge_profile_id', profile.id);

  const assignedSubjectIds = (assignments ?? []).map((a) => a.subject_id);
  const assignedProgramIds = Array.from(new Set((assignments ?? []).map((a) => a.program_id)));

  const [{ data: students }, { data: criteria }, { data: myEntries }] =
    assignedSubjectIds.length > 0
      ? await Promise.all([
          db
            .from('program_students')
            .select('id, student_name, program_id, subject_id, subject_name, schools ( name )')
            .in('program_id', assignedProgramIds)
            .in('subject_id', assignedSubjectIds)
            .order('student_name'),
          db
            .from('musabaqa_criteria')
            .select('*')
            .in('program_id', assignedProgramIds)
            .order('sort_order'),
          db
            .from('musabaqa_score_entries')
            .select('*')
            .eq('judge_profile_id', profile.id),
        ])
      : [{ data: [] }, { data: [] }, { data: [] }];

  const backHref =
    profile.role_type === 'super_admin'
      ? '/admin'
      : profile.role_type === 'executive'
      ? '/executive'
      : '/member';

  return (
    <PortalShell
      title={isHa ? 'Makin Alkalai (Musabaqa)' : 'Judge Scoring (Musabaqa)'}
      roleBadge={profile.membership_no ?? 'Judge'}
      userName={profile.full_name}
    >
      <div className="mb-4 flex items-center justify-between gap-2">
        <Link href={backHref} className="text-xs font-semibold text-[var(--brand-green)] hover:underline">
          ← {isHa ? 'Koma Dashboard' : 'Back to Portal'}
        </Link>
        <span className="text-xs text-slate-500">
          {isHa ? 'Rukunai da aka ba ka:' : 'Assigned Categories:'} {(assignments ?? []).length}
        </span>
      </div>

      {(assignments ?? []).length === 0 ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
          {isHa
            ? 'Ba a ba ka wani rukuni na alkalanci ba tukuna.'
            : 'You have not been assigned to any Musabaqa categories yet.'}
        </div>
      ) : (
        <div className="space-y-4">
          {(students ?? []).map((st) => {
            const schoolObj = Array.isArray(st.schools) ? st.schools[0] : st.schools;
            const stCriteria = (criteria ?? []).filter(
              (c) => c.program_id === st.program_id && (!c.subject_id || c.subject_id === st.subject_id)
            );
            const stEntries = (myEntries ?? []).filter((e) => e.student_id === st.id);
            const isLocked = stEntries.length > 0 && stEntries.every((e) => e.is_locked);
            const total = stEntries.reduce((sum, e) => sum + Number(e.score ?? 0), 0);
            const tieBreak = stEntries[0]?.tie_break_score ?? 0;

            return (
              <form
                key={st.id}
                action={submitJudgeScoresAction}
                className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3"
              >
                <input type="hidden" name="student_id" value={st.id} />
                <input type="hidden" name="program_id" value={st.program_id} />

                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">{st.student_name}</h2>
                    <p className="text-xs text-slate-500">
                      {(schoolObj as { name?: string } | null)?.name ?? 'School'} · {st.subject_name}
                    </p>
                  </div>
                  <div className="text-right">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        isLocked
                          ? 'bg-emerald-50 text-[var(--brand-green)] border border-emerald-200'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {isLocked ? <Lock className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}
                      {isLocked ? (isHa ? 'An Kulle' : 'Locked') : isHa ? 'A Bude' : 'Open'}
                    </span>
                    {stEntries.length > 0 && (
                      <p className="mt-1 text-xs font-bold text-[var(--brand-green)]">
                        {isHa ? 'Jimla:' : 'Total:'} {total}
                      </p>
                    )}
                  </div>
                </div>

                {stCriteria.length === 0 ? (
                  <p className="text-xs text-amber-700">
                    {isHa ? 'Admin bai sa ka’idojin maki ba tukuna.' : 'Super Admin has not added scoring criteria yet.'}
                  </p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {stCriteria.map((c) => {
                      const prev = stEntries.find((e) => e.criterion_id === c.id);
                      return (
                        <label key={c.id} className="block space-y-1 text-xs">
                          <span className="font-semibold text-slate-700">
                            {isHa && c.title_ha ? c.title_ha : c.title_en} (Max {c.max_marks})
                          </span>
                          <input
                            name={`criterion_${c.id}`}
                            type="number"
                            step="0.5"
                            min={0}
                            max={Number(c.max_marks)}
                            required
                            defaultValue={prev ? Number(prev.score) : ''}
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                          />
                        </label>
                      );
                    })}
                    <label className="block space-y-1 text-xs">
                      <span className="font-semibold text-slate-700">
                        {isHa ? 'Makin Raba Kulli (Tie-Break)' : 'Tie-Break Score (Optional)'}
                      </span>
                      <input
                        name="tie_break_score"
                        type="number"
                        step="0.5"
                        min={0}
                        defaultValue={Number(tieBreak)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                    </label>
                  </div>
                )}

                {isLocked && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-1.5 text-xs">
                    <label className="block font-semibold text-amber-900">
                      {isHa
                        ? 'Dalilin Gyara (Ana bukata don gyara makin da aka kulle):'
                        : 'Correction Reason (Required to edit locked scores — logged to Audit):'}
                    </label>
                    <input
                      name="correction_reason"
                      required
                      placeholder={isHa ? 'Rubuta dalili...' : 'Explain why this locked score is being corrected...'}
                      className="w-full rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs"
                    />
                  </div>
                )}

                {stCriteria.length > 0 && (
                  <button
                    type="submit"
                    className="w-full sm:w-auto rounded-xl bg-[var(--brand-green)] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[var(--brand-green-dark)]"
                  >
                    {isLocked
                      ? isHa
                        ? 'Sabunta & Ajiye Dalili'
                        : 'Update Locked Score & Log Reason'
                      : isHa
                      ? 'Aika & Kulle Maki'
                      : 'Submit & Lock Scores'}
                  </button>
                )}
              </form>
            );
          })}
          {(students ?? []).length === 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
              {isHa ? 'Babu dalibai a rukuninka tukuna.' : 'No participants registered in your assigned categories yet.'}
            </div>
          )}
        </div>
      )}
    </PortalShell>
  );
}

export default function JudgePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <JudgeContent />
    </Suspense>
  );
}
