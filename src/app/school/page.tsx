import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { PortalShell } from '@/components/PortalShell';
import {
  requestJoinProgramAction,
  registerSingleStudentAction,
  importStudentsExcelAction,
} from './actions';

async function SchoolContent() {
  if (!isSupabaseConfigured()) redirect('/login');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: school } = await supabase
    .from('schools')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!school) {
    return (
      <PortalShell title="School Portal" roleBadge="School" userName={user.email ?? 'School'}>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          No school record linked to this account yet.
        </div>
      </PortalShell>
    );
  }

  const [{ data: programs }, { data: requests }, { data: students }, { data: scores }] = await Promise.all([
    supabase.from('programs').select('id, title_en, program_type, base_fee, school_discount_pct, registration_deadline').eq('is_published', true),
    supabase.from('school_program_requests').select('*').eq('school_id', school.id),
    supabase.from('program_students').select('*, programs ( title_en )').eq('school_id', school.id).order('created_at', { ascending: false }),
    supabase.from('competition_scores').select('*, program_students!inner ( student_name, school_id, subject_name )').eq('program_students.school_id', school.id).eq('is_published', true),
  ]);

  const acceptedRequests = (requests ?? []).filter((r) => r.status === 'accepted');

  return (
    <PortalShell title={school.name} roleBadge={`School · ${school.status}`} userName={school.contact_person}>
      <div className="space-y-6">
        {/* Fee & Discount Summary */}
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-semibold uppercase text-slate-500">Approval Status</p>
            <p className="mt-1 text-lg font-bold capitalize text-[var(--brand-green)]">{school.status}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-semibold uppercase text-slate-500">System School Discount</p>
            <p className="mt-1 text-lg font-bold text-slate-900">30% Off Program Fees</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-semibold uppercase text-slate-500">Registered Students</p>
            <p className="mt-1 text-lg font-bold text-slate-900">{(students ?? []).length}</p>
          </div>
        </div>

        {/* Request to Join Programs */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">Programs &amp; Projects</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Request to join a program. Once Admin accepts your request, you can register participating students.
          </p>
          <div className="mt-4 space-y-3">
            {(programs ?? []).map((p) => {
              const req = (requests ?? []).find((r) => r.program_id === p.id);
              const discounted = Number(p.base_fee) * (1 - Number(p.school_discount_pct) / 100);
              return (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                  <div>
                    <p className="font-bold text-slate-900">{p.title_en}</p>
                    <p className="text-slate-500">
                      Fee: ₦{Number(p.base_fee).toLocaleString()} → School Rate: ₦{discounted.toLocaleString()} ({p.school_discount_pct}% off)
                      {p.registration_deadline ? ` · Deadline: ${p.registration_deadline}` : ''}
                    </p>
                  </div>
                  {req ? (
                    <span className="rounded-full bg-white px-3 py-1 font-semibold capitalize border border-slate-200">
                      {req.status}
                    </span>
                  ) : (
                    <form action={requestJoinProgramAction}>
                      <input type="hidden" name="program_id" value={p.id} />
                      <button type="submit" className="rounded-lg bg-[var(--brand-green)] px-3 py-1.5 font-semibold text-white">
                        Request to Join
                      </button>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Register Students (ONLY if accepted) */}
        {acceptedRequests.length > 0 && (
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="text-base font-bold text-slate-900">Register Participating Student</h2>
              <form action={registerSingleStudentAction} className="mt-4 space-y-3">
                <select name="program_id" required className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  {acceptedRequests.map((r) => {
                    const prog = (programs ?? []).find((p) => p.id === r.program_id);
                    return (
                      <option key={r.id} value={r.program_id}>{prog?.title_en ?? r.program_id}</option>
                    );
                  })}
                </select>
                <input name="student_name" required placeholder="Student Full Name" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <div className="grid grid-cols-2 gap-2">
                  <select name="gender" required className="rounded-xl border border-slate-300 px-3 py-2 text-sm">
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                  </select>
                  <input name="age_or_class" required placeholder="Age or Class" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <input name="subject_name" required placeholder="Subject / Category" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <button type="submit" className="rounded-xl bg-[var(--brand-green)] px-4 py-2 text-xs font-semibold text-white">
                  Add Student
                </button>
              </form>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="text-base font-bold text-slate-900">Bulk Import Students from Excel</h2>
              <p className="mt-1 text-xs text-slate-500">
                Upload `.xlsx`, `.xls`, or `.csv` with columns: <code>name</code>, <code>gender</code>, <code>age_or_class</code>, <code>subject</code>.
              </p>
              <form action={importStudentsExcelAction} className="mt-4 space-y-3">
                <select name="program_id" required className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  {acceptedRequests.map((r) => {
                    const prog = (programs ?? []).find((p) => p.id === r.program_id);
                    return (
                      <option key={r.id} value={r.program_id}>{prog?.title_en ?? r.program_id}</option>
                    );
                  })}
                </select>
                <input name="excel_file" type="file" accept=".xlsx,.xls,.csv" required className="block w-full text-xs" />
                <button type="submit" className="rounded-xl bg-[var(--brand-navy)] px-4 py-2 text-xs font-semibold text-white">
                  Import Excel Students
                </button>
              </form>
            </section>
          </div>
        )}

        {/* Registered Students & Published Results */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">Registered Students &amp; Published Results</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Student</th>
                  <th className="py-2 pr-3">Gender</th>
                  <th className="py-2 pr-3">Age / Class</th>
                  <th className="py-2 pr-3">Subject</th>
                  <th className="py-2">Result / Certificate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(students ?? []).map((st) => {
                  const res = (scores ?? []).find((sc) => sc.student_id === st.id);
                  return (
                    <tr key={st.id}>
                      <td className="py-2 pr-3 font-semibold text-slate-900">{st.student_name}</td>
                      <td className="py-2 pr-3 capitalize">{st.gender}</td>
                      <td className="py-2 pr-3">{st.age_or_class}</td>
                      <td className="py-2 pr-3">{st.subject_name}</td>
                      <td className="py-2">
                        {res ? `Score: ${res.score} · Rank #${res.rank ?? '—'} · Cert: ${res.certificate_code ?? 'Issued'}` : 'Pending'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </PortalShell>
  );
}

export default function SchoolDashboardPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <SchoolContent />
    </Suspense>
  );
}
