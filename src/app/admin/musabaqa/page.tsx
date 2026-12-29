import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { Monitor, Trophy, ShieldCheck } from 'lucide-react';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { PortalShell } from '@/components/PortalShell';
import { ADMIN_PORTAL_MENU } from '@/lib/navigation/portal-menus';
import { getMusabaqaScoreboard } from '@/lib/musabaqa/scoreboard';
import { addProgramSubjectAction, removeProgramSubjectAction } from '@/app/admin/programs/actions';
import {
  addCriterionAction,
  removeCriterionAction,
  assignJudgeAction,
  removeJudgeAction,
  toggleRankingsReleaseAction,
} from './actions';

async function AdminMusabaqaContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ programId?: string }>;
}) {
  const { programId: selectedProgramId } = await searchParamsPromise;
  if (!isSupabaseConfigured()) redirect('/login');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, full_name, role_type')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!profile || profile.role_type !== 'super_admin') redirect('/login');

  const db = createAdminClient() ?? supabase;
  const [{ data: programs }, { data: activeMembers }] = await Promise.all([
    db
      .from('programs')
      .select('id, title_en, program_type, rankings_released, tie_break_rule')
      .eq('is_archived', false)
      .order('created_at', { ascending: false }),
    db
      .from('profiles')
      .select('id, full_name, membership_no, role_type')
      .eq('status', 'active')
      .order('full_name'),
  ]);

  const activeProgram =
    (programs ?? []).find((p) => p.id === selectedProgramId) ?? programs?.[0] ?? null;

  const [{ data: subjects }, { data: criteria }, { data: assignments }, { data: audits }, scoreboard] =
    activeProgram
      ? await Promise.all([
          db.from('program_subjects').select('id, name, category').eq('program_id', activeProgram.id).order('name'),
          db
            .from('musabaqa_criteria')
            .select('*, program_subjects ( name )')
            .eq('program_id', activeProgram.id)
            .order('sort_order'),
          db
            .from('musabaqa_judge_assignments')
            .select('id, subject_id, judge_profile_id, program_subjects ( name ), profiles ( full_name, membership_no )')
            .eq('program_id', activeProgram.id),
          db
            .from('musabaqa_score_audit')
            .select('*, profiles ( full_name ), program_students ( student_name ), musabaqa_criteria ( title_en )')
            .order('created_at', { ascending: false })
            .limit(20),
          getMusabaqaScoreboard(activeProgram.id, { includeUnpublishedRanks: true }),
        ])
      : [{ data: [] }, { data: [] }, { data: [] }, { data: [] }, { program: null, subjects: [], rows: [] }];

  return (
    <PortalShell
      title="Live Musabaqa Scoreboard Setup"
      roleBadge="Super Admin"
      userName={profile.full_name}
      menuItems={ADMIN_PORTAL_MENU}
    >
      <div className="space-y-6">
        {/* Program Selector & Projector Link */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase text-slate-500">Program:</span>
            {(programs ?? []).map((p) => (
              <Link
                key={p.id}
                href={`/admin/musabaqa?programId=${p.id}`}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                  activeProgram?.id === p.id
                    ? 'bg-[var(--brand-green)] text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {p.title_en}
              </Link>
            ))}
          </div>

          {activeProgram && (
            <div className="flex flex-wrap items-center gap-2">
              <form action={toggleRankingsReleaseAction}>
                <input type="hidden" name="program_id" value={activeProgram.id} />
                <input
                  type="hidden"
                  name="release"
                  value={activeProgram.rankings_released ? 'false' : 'true'}
                />
                <button
                  type="submit"
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
                    activeProgram.rankings_released
                      ? 'bg-amber-100 text-amber-900 border border-amber-300'
                      : 'bg-[var(--brand-green)] text-white'
                  }`}
                >
                  <Trophy className="h-3.5 w-3.5" />
                  {activeProgram.rankings_released ? 'Hide Public Rankings' : 'Release Public Rankings'}
                </button>
              </form>

              <Link
                href={`/scoreboard/${activeProgram.id}`}
                target="_blank"
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white"
              >
                <Monitor className="h-3.5 w-3.5" />
                Open Projector View
              </Link>
            </div>
          )}
        </section>

        {!activeProgram ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
            Create an active program first in Programs Manager.
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Categories / Subjects */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
              <h2 className="text-base font-bold text-slate-900">1. Categories / Subjects</h2>
              <form action={addProgramSubjectAction} className="flex flex-wrap gap-2 text-xs">
                <input type="hidden" name="program_id" value={activeProgram.id} />
                <input name="name" required placeholder="Category Name (e.g. 60 Hizb)" className="flex-1 min-w-[160px] rounded-xl border border-slate-300 px-3 py-2" />
                <input name="category" placeholder="Group (optional)" className="w-32 rounded-xl border border-slate-300 px-3 py-2" />
                <button type="submit" className="rounded-xl bg-[var(--brand-green)] px-4 py-2 font-semibold text-white">
                  Add Category
                </button>
              </form>
              <div className="space-y-1.5 text-xs">
                {(subjects ?? []).map((s) => (
                  <div key={s.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 border border-slate-200">
                    <span className="font-semibold text-slate-800">{s.name}</span>
                    <form action={removeProgramSubjectAction}>
                      <input type="hidden" name="subject_id" value={s.id} />
                      <button type="submit" className="text-red-600 font-semibold hover:underline">Remove</button>
                    </form>
                  </div>
                ))}
                {(subjects ?? []).length === 0 && <p className="text-slate-500">No categories added yet.</p>}
              </div>
            </section>

            {/* Assign Judges */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
              <h2 className="text-base font-bold text-slate-900">2. Assign Judges to Categories</h2>
              <form action={assignJudgeAction} className="space-y-2 text-xs">
                <input type="hidden" name="program_id" value={activeProgram.id} />
                <div className="grid gap-2 sm:grid-cols-2">
                  <select name="subject_id" required className="rounded-xl border border-slate-300 px-3 py-2">
                    <option value="">Select Category...</option>
                    {(subjects ?? []).map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                  <select name="judge_profile_id" required className="rounded-xl border border-slate-300 px-3 py-2">
                    <option value="">Select Judge...</option>
                    {(activeMembers ?? []).map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.full_name} {m.membership_no ? `(${m.membership_no})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <button type="submit" className="rounded-xl bg-[var(--brand-green)] px-4 py-2 font-semibold text-white">
                  Assign Judge
                </button>
              </form>
              <div className="space-y-1.5 text-xs">
                {(assignments ?? []).map((a) => {
                  const sub = a.program_subjects as { name?: string } | null;
                  const prof = a.profiles as { full_name?: string } | null;
                  return (
                    <div key={a.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 border border-slate-200">
                      <span>
                        <strong>{prof?.full_name}</strong> → {sub?.name}
                      </span>
                      <form action={removeJudgeAction}>
                        <input type="hidden" name="assignment_id" value={a.id} />
                        <button type="submit" className="text-red-600 font-semibold hover:underline">Remove</button>
                      </form>
                    </div>
                  );
                })}
                {(assignments ?? []).length === 0 && <p className="text-slate-500">No judges assigned yet.</p>}
              </div>
            </section>

            {/* Scoring Criteria */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4 lg:col-span-2">
              <h2 className="text-base font-bold text-slate-900">3. Scoring Criteria &amp; Maximum Marks (EN / HA)</h2>
              <form action={addCriterionAction} className="grid gap-2 sm:grid-cols-5 text-xs">
                <input type="hidden" name="program_id" value={activeProgram.id} />
                <select name="subject_id" className="rounded-xl border border-slate-300 px-3 py-2">
                  <option value="">All Categories</option>
                  {(subjects ?? []).map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
                <input name="title_en" required placeholder="Criterion (English, e.g. Tajwid)" className="rounded-xl border border-slate-300 px-3 py-2" />
                <input name="title_ha" placeholder="Criterion (Hausa, e.g. Tajwidi)" className="rounded-xl border border-slate-300 px-3 py-2" />
                <input name="max_marks" type="number" step="0.5" min={1} required defaultValue={30} placeholder="Max Marks" className="rounded-xl border border-slate-300 px-3 py-2" />
                <button type="submit" className="rounded-xl bg-[var(--brand-green)] px-4 py-2 font-semibold text-white">
                  Add Criterion
                </button>
              </form>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                {(criteria ?? []).map((c) => {
                  const sub = c.program_subjects as { name?: string } | null;
                  return (
                    <div key={c.id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div>
                        <p className="font-bold text-slate-900">{c.title_en} {c.title_ha ? `/ ${c.title_ha}` : ''}</p>
                        <p className="text-slate-500">{sub?.name ?? 'All Categories'} · Max {c.max_marks} marks</p>
                      </div>
                      <form action={removeCriterionAction}>
                        <input type="hidden" name="program_id" value={activeProgram.id} />
                        <input type="hidden" name="criterion_id" value={c.id} />
                        <button type="submit" className="text-red-600 font-semibold">×</button>
                      </form>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Admin Live Standings */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3 lg:col-span-2">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">
                  4. Live Scoreboard Preview ({activeProgram.rankings_released ? 'Publicly Released' : 'Hidden from Public'})
                </h2>
                <span className="text-xs text-slate-500">Tie-break: Tie-Break Score → Earliest Submission</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500 uppercase">
                    <tr>
                      <th className="py-2 pr-3">Rank</th>
                      <th className="py-2 pr-3">Participant</th>
                      <th className="py-2 pr-3">School</th>
                      <th className="py-2 pr-3">Category</th>
                      <th className="py-2 pr-3">Total Score</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {scoreboard.rows.map((r) => (
                      <tr key={r.studentId}>
                        <td className="py-2 pr-3 font-bold">#{r.rank ?? '—'}</td>
                        <td className="py-2 pr-3 font-semibold text-slate-900">{r.studentName}</td>
                        <td className="py-2 pr-3 text-slate-600">{r.schoolName}</td>
                        <td className="py-2 pr-3">{r.subjectName}</td>
                        <td className="py-2 pr-3 font-bold text-[var(--brand-green)]">{r.totalScore}</td>
                        <td className="py-2">{r.isLocked ? 'Locked' : 'Open'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {scoreboard.rows.length === 0 && (
                  <p className="py-4 text-xs text-slate-500">No participants registered for this program yet.</p>
                )}
              </div>
            </section>

            {/* Locked Score Correction Audit Log */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3 lg:col-span-2">
              <div className="flex items-center gap-2 text-slate-900">
                <ShieldCheck className="h-4 w-4 text-[var(--brand-green)]" />
                <h2 className="text-base font-bold">Locked Score Correction Audit Log</h2>
              </div>
              <div className="space-y-2 text-xs">
                {(audits ?? []).map((au) => {
                  const prof = au.profiles as { full_name?: string } | null;
                  const stu = au.program_students as { student_name?: string } | null;
                  const crit = au.musabaqa_criteria as { title_en?: string } | null;
                  return (
                    <div key={au.id} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                      <p className="font-semibold text-slate-900">
                        {prof?.full_name} changed {stu?.student_name} ({crit?.title_en}) from {au.old_score} → {au.new_score}
                      </p>
                      <p className="text-slate-600">Reason: {au.reason} · {new Date(au.created_at).toLocaleString()}</p>
                    </div>
                  );
                })}
                {(audits ?? []).length === 0 && <p className="text-slate-500">No post-lock score corrections recorded.</p>}
              </div>
            </section>
          </div>
        )}
      </div>
    </PortalShell>
  );
}

export default function AdminMusabaqaPage({
  searchParams,
}: {
  searchParams: Promise<{ programId?: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <AdminMusabaqaContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
