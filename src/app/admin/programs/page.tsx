import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { PortalShell } from '@/components/PortalShell';
import {
  decideSchoolAction,
  createDirectSchoolAction,
  importSchoolsCsvAction,
  createProgramAction,
  removeProgramAction,
  toggleSchoolDiscountAction,
  decideSchoolProgramRequestAction,
  saveJudgeScoreAction,
} from './actions';

async function AdminProgramsContent() {
  if (!isSupabaseConfigured()) redirect('/login');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, role_type')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!profile || profile.role_type !== 'super_admin') redirect('/login');

  const [
    { data: pendingSchools },
    { data: approvedSchools },
    { data: programs },
    { data: requests },
    { data: students },
  ] = await Promise.all([
    supabase.from('schools').select('*').eq('status', 'pending').order('created_at'),
    supabase.from('schools').select('id, name, email, has_system_discount').eq('status', 'approved').order('name'),
    supabase
      .from('programs')
      .select('id, title_en, program_type, base_fee, student_registration_fee, max_students_per_school, min_age, max_age, allowed_classes, is_yearly')
      .order('created_at', { ascending: false }),
    supabase
      .from('school_program_requests')
      .select('*, schools ( name ), programs ( title_en )')
      .eq('status', 'requested'),
    supabase
      .from('program_students')
      .select('id, student_name, program_id, subject_name, schools ( name )')
      .order('created_at', { ascending: false })
      .limit(30),
  ]);

  return (
    <PortalShell title="Schools, Programs & Scores" roleBadge="Super Admin" userName={profile.full_name}>
      <div className="mb-4">
        <Link href="/admin" className="text-xs font-semibold text-[var(--brand-green)] hover:underline">
          ← Back to Admin Dashboard
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Add School Directly & CSV Import */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">Add New School Directly</h2>
            <form action={createDirectSchoolAction} className="mt-3 space-y-2.5">
              <input name="name" required placeholder="1. School Name *" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" />
              <input name="address" required placeholder="2. School Address *" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" />
              <div className="grid grid-cols-2 gap-2">
                <input name="head_name" required placeholder="3. Head of School *" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
                <input name="phone" required placeholder="4. Phone Number *" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input name="school_number" placeholder="5. School Number" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
                <input name="email" type="email" required placeholder="6. Gmail *" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
                <input name="password" type="text" placeholder="7. Password (auto if blank)" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
              </div>
              <button type="submit" className="rounded-xl bg-[var(--brand-green)] px-4 py-2 text-xs font-semibold text-white">
                Add Approved School
              </button>
            </form>
          </div>

          <div className="border-t border-slate-100 pt-4 space-y-2">
            <h3 className="text-sm font-bold text-slate-900">Import Schools via CSV / Excel</h3>
            <p className="text-xs text-slate-600">
              Columns: <code>School Name</code>, <code>School Address</code>, <code>Head of School</code>,{' '}
              <code>Phone Number</code>, <code>School Number</code>, <code>Gmail</code>, <code>Password</code>.
            </p>
            <form action={importSchoolsCsvAction} className="space-y-2">
              <input name="csv_file" type="file" accept=".csv,.xlsx,.xls" required className="block w-full text-xs" />
              <button type="submit" className="rounded-xl bg-[var(--brand-navy)] px-4 py-2 text-xs font-semibold text-white">
                Upload &amp; Import Schools
              </button>
            </form>
          </div>
        </section>

        {/* Pending Schools */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">Pending School Registrations</h2>
            <div className="mt-3 space-y-3">
              {(pendingSchools ?? []).map((s) => (
                <div key={s.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-2">
                  <p className="font-bold text-slate-900">{s.name}</p>
                  <p className="text-slate-600">
                    Head: {s.head_name} · Contact: {s.contact_person} ({s.phone}) · {s.email}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <form action={decideSchoolAction}>
                      <input type="hidden" name="school_id" value={s.id} />
                      <input type="hidden" name="decision" value="approved" />
                      <button type="submit" className="rounded-lg bg-[var(--brand-green)] px-3 py-1 font-semibold text-white">
                        Approve &amp; Email
                      </button>
                    </form>
                    <form action={decideSchoolAction} className="flex gap-1.5">
                      <input type="hidden" name="school_id" value={s.id} />
                      <input type="hidden" name="decision" value="rejected" />
                      <input name="reason" placeholder="Optional reason" className="rounded-lg border border-slate-300 bg-white px-2 py-1" />
                      <button type="submit" className="rounded-lg bg-[var(--brand-red)] px-3 py-1 font-semibold text-white">
                        Reject
                      </button>
                    </form>
                  </div>
                </div>
              ))}
              {(pendingSchools ?? []).length === 0 && (
                <p className="text-xs text-slate-500">No pending school registrations.</p>
              )}
            </div>
          </div>

          {/* Assign System School Discount */}
          <div className="border-t border-slate-100 pt-4">
            <h3 className="text-sm font-bold text-slate-900">Select Schools for System Discount (30%)</h3>
            <div className="mt-2 space-y-2 text-xs">
              {(approvedSchools ?? []).map((sch) => (
                <div key={sch.id} className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
                  <span className="font-medium text-slate-800">{sch.name}</span>
                  <form action={toggleSchoolDiscountAction}>
                    <input type="hidden" name="school_id" value={sch.id} />
                    <input type="hidden" name="has_system_discount" value={sch.has_system_discount ? 'false' : 'true'} />
                    <button
                      type="submit"
                      className={`rounded px-2.5 py-1 font-semibold ${
                        sch.has_system_discount
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {sch.has_system_discount ? 'Discount Active (Click to Remove)' : 'Assign Discount'}
                    </button>
                  </form>
                </div>
              ))}
              {(approvedSchools ?? []).length === 0 && (
                <p className="text-xs text-slate-500">No approved schools yet.</p>
              )}
            </div>
          </div>
        </section>

        {/* Add / Remove Yearly Program & Student Limits */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">Add Project / Program (with Student Limits)</h2>
            <form action={createProgramAction} className="mt-3 space-y-2.5">
              <input name="title_en" required placeholder="Program Title" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <div className="grid grid-cols-2 gap-2">
                <select name="program_type" className="rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  <option value="matayassara">Matayassara</option>
                  <option value="musabaqa">Musabaqa</option>
                  <option value="muhadara">Muhadara</option>
                  <option value="musaffa">Musaffa</option>
                  <option value="inter_school">Inter-School</option>
                  <option value="project">Project</option>
                  <option value="other">Other</option>
                </select>
                <select name="fee_type" className="rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  <option value="per_school">Fee Per School</option>
                  <option value="per_student">Fee Per Student</option>
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input name="base_fee" type="number" min={0} placeholder="School Fee (₦)" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <input name="student_registration_fee" type="number" min={0} placeholder="Student Reg Fee (₦)" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <input name="max_students_per_school" type="number" min={1} placeholder="Max Students" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input name="min_age" type="number" min={1} placeholder="Min Age" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <input name="max_age" type="number" min={1} placeholder="Max Age" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <input name="allowed_classes" placeholder="Allowed Classes (e.g. JSS1, JSS2)" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input name="start_date" type="date" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <input name="registration_deadline" type="date" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input type="checkbox" name="is_yearly" /> Mark as Yearly Project / Program
              </label>
              <textarea name="description" rows={2} placeholder="Description & eligibility..." className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <button type="submit" className="rounded-xl bg-[var(--brand-green)] px-4 py-2 text-xs font-semibold text-white">
                Publish Program
              </button>
            </form>
          </div>

          <div className="border-t border-slate-100 pt-3 space-y-2 text-xs">
            <h3 className="font-bold text-slate-900">Active Programs (Remove Yearly / Old Programs)</h3>
            {(programs ?? []).map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
                <div>
                  <p className="font-semibold text-slate-900">
                    {p.title_en} {p.is_yearly ? '(Yearly)' : ''}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Student Fee: ₦{Number(p.student_registration_fee ?? 0).toLocaleString()}
                    {p.max_students_per_school ? ` · Max Students: ${p.max_students_per_school}` : ''}
                    {p.min_age || p.max_age ? ` · Age: ${p.min_age ?? 0}-${p.max_age ?? '∞'}` : ''}
                    {p.allowed_classes ? ` · Classes: ${p.allowed_classes}` : ''}
                  </p>
                </div>
                <form action={removeProgramAction}>
                  <input type="hidden" name="program_id" value={p.id} />
                  <button type="submit" className="rounded bg-red-50 px-2.5 py-1 font-semibold text-red-700">
                    Remove
                  </button>
                </form>
              </div>
            ))}
          </div>
        </section>

        {/* School Program Join Requests (with Total Amount & Max Students override) */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">School Program Join Requests</h2>
          <div className="mt-3 space-y-3">
            {(requests ?? []).map((r) => {
              const sch = r.schools as { name?: string } | null;
              const prog = r.programs as { title_en?: string } | null;
              return (
                <div key={r.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-2">
                  <div>
                    <p className="font-bold text-slate-900">{sch?.name}</p>
                    <p className="text-slate-600">Program: {prog?.title_en}</p>
                  </div>
                  <form action={decideSchoolProgramRequestAction} className="space-y-2">
                    <input type="hidden" name="request_id" value={r.id} />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        name="assigned_total_amount"
                        type="number"
                        min={0}
                        placeholder="Total Amount to Pay (₦)"
                        className="rounded border border-slate-300 bg-white px-2 py-1"
                      />
                      <input
                        name="max_students_override"
                        type="number"
                        min={1}
                        placeholder="Max Students Limit"
                        className="rounded border border-slate-300 bg-white px-2 py-1"
                      />
                    </div>
                    <div className="flex gap-1.5">
                      <button name="status" value="accepted" type="submit" className="rounded bg-[var(--brand-green)] px-2.5 py-1 font-semibold text-white">
                        Accept
                      </button>
                      <button name="status" value="rejected" type="submit" className="rounded bg-[var(--brand-red)] px-2.5 py-1 font-semibold text-white">
                        Reject
                      </button>
                    </div>
                  </form>
                </div>
              );
            })}
            {(requests ?? []).length === 0 && (
              <p className="text-xs text-slate-500">No pending program join requests.</p>
            )}
          </div>
        </section>

        {/* Judges' Score Entry */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">Judges&apos; Score &amp; Certificate Entry</h2>
          <form action={saveJudgeScoreAction} className="mt-3 space-y-2.5">
            <select name="program_id" required className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
              <option value="">Select Program...</option>
              {(programs ?? []).map((p) => (
                <option key={p.id} value={p.id}>{p.title_en}</option>
              ))}
            </select>
            <select name="student_id" required className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
              <option value="">Select Student...</option>
              {(students ?? []).map((st) => (
                <option key={st.id} value={st.id}>
                  {st.student_name} ({st.subject_name})
                </option>
              ))}
            </select>
            <div className="grid grid-cols-3 gap-2">
              <input name="judge_name" placeholder="Judge Name" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <input name="score" type="number" step="0.1" required placeholder="Score" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <input name="rank" type="number" min={1} placeholder="Rank" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input type="checkbox" name="is_published" defaultChecked /> Publish Result &amp; Issue Certificate Code
            </label>
            <button type="submit" className="rounded-xl bg-[var(--brand-navy)] px-4 py-2 text-xs font-semibold text-white">
              Save Score
            </button>
          </form>
        </section>
      </div>
    </PortalShell>
  );
}

export default function AdminProgramsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <AdminProgramsContent />
    </Suspense>
  );
}
