import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { PortalShell } from '@/components/PortalShell';
import { BankAccountCard } from '@/components/BankAccountCard';
import { SCHOOL_PORTAL_MENU } from '@/lib/navigation/portal-menus';
import {
  requestJoinProgramAction,
  registerSingleStudentAction,
  importStudentsExcelAction,
  uploadSchoolReceiptAction,
  updateSchoolProfileAction,
  updateStudentAction,
  deleteStudentAction,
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

  const [{ data: programs }, { data: requests }, { data: students }, { data: payments }, { data: scores }] =
    await Promise.all([
      supabase
        .from('programs')
        .select('id, title_en, program_type, base_fee, student_registration_fee, school_discount_pct, max_students_per_school, min_age, max_age, allowed_classes, registration_deadline')
        .eq('is_published', true),
      supabase.from('school_program_requests').select('*').eq('school_id', school.id),
      supabase
        .from('program_students')
        .select('*, programs ( title_en )')
        .eq('school_id', school.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('payments')
        .select('*, programs ( title_en )')
        .eq('school_id', school.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('competition_scores')
        .select('*, program_students!inner ( student_name, school_id, subject_name )')
        .eq('program_students.school_id', school.id)
        .eq('is_published', true),
    ]);

  const acceptedRequests = (requests ?? []).filter((r) => r.status === 'accepted');

  // Compute Total Amount to Pay, Amount Paid, and Amount to Balance
  let totalToPay = 0;
  for (const req of acceptedRequests) {
    const prog = (programs ?? []).find((p) => p.id === req.program_id);
    if (!prog) continue;
    if (req.assigned_total_amount !== null && req.assigned_total_amount !== undefined) {
      totalToPay += Number(req.assigned_total_amount);
    } else {
      const regStudentsCount = (students ?? []).filter((st) => st.program_id === req.program_id).length;
      const base = Number(prog.base_fee ?? 0) + regStudentsCount * Number(prog.student_registration_fee ?? 0);
      const discounted = school.has_system_discount
        ? base * (1 - Number(prog.school_discount_pct ?? 30) / 100)
        : base;
      totalToPay += discounted;
    }
  }

  const amountPaid = (payments ?? [])
    .filter((p) => p.status === 'recorded')
    .reduce((sum, p) => sum + Number(p.amount), 0);
  const amountToBalance = Math.max(totalToPay - amountPaid, 0);

  return (
    <PortalShell
      title={school.name}
      roleBadge={school.school_code ? `${school.school_code} · ${school.status}` : `School · ${school.status}`}
      userName={school.contact_person}
      menuItems={SCHOOL_PORTAL_MENU}
    >
      <div className="space-y-6">
        {/* Financial & Discount Summary */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-semibold uppercase text-slate-500">System School Discount</p>
            <p className="mt-1 text-base font-bold text-[var(--brand-green)]">
              {school.has_system_discount ? '30% Discount Active' : 'Standard Rate (Not Assigned)'}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-semibold uppercase text-slate-500">Total Amount to Pay</p>
            <p className="mt-1 text-xl font-bold text-slate-900">₦{totalToPay.toLocaleString()}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-semibold uppercase text-slate-500">Amount Paid</p>
            <p className="mt-1 text-xl font-bold text-[var(--brand-green)]">₦{amountPaid.toLocaleString()}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-semibold uppercase text-slate-500">Amount to Balance</p>
            <p className="mt-1 text-xl font-bold text-[var(--brand-red)]">₦{amountToBalance.toLocaleString()}</p>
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
              const base = Number(p.base_fee ?? 0);
              const rate = school.has_system_discount
                ? base * (1 - Number(p.school_discount_pct ?? 30) / 100)
                : base;
              return (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                  <div>
                    <p className="font-bold text-slate-900">{p.title_en}</p>
                    <p className="text-slate-600">
                      School Fee: ₦{rate.toLocaleString()} · Student Reg Fee: ₦{Number(p.student_registration_fee ?? 0).toLocaleString()}
                      {p.max_students_per_school ? ` · Max Students: ${p.max_students_per_school}` : ''}
                      {p.min_age || p.max_age ? ` · Age Limit: ${p.min_age ?? 0}-${p.max_age ?? '∞'}` : ''}
                      {p.allowed_classes ? ` · Classes: ${p.allowed_classes}` : ''}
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
                <div className="grid grid-cols-3 gap-2">
                  <select name="gender" required className="rounded-xl border border-slate-300 px-3 py-2 text-sm">
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                  </select>
                  <input name="student_age" type="number" min={1} required placeholder="Age" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  <input name="student_class" required placeholder="Class (e.g. JSS 1)" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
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
                Upload `.xlsx`, `.xls`, or `.csv` with columns: <code>name</code>, <code>gender</code>, <code>age</code>, <code>class</code>, <code>subject</code>.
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

        {/* Upload Payment Receipt & Edit School Profile */}
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900">Upload Receipt of Payment</h2>
            <BankAccountCard compact />
            <form action={uploadSchoolReceiptAction} className="space-y-3">
              <select name="program_id" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="">General School Fee / All Programs</option>
                {(programs ?? []).map((p) => (
                  <option key={p.id} value={p.id}>{p.title_en}</option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input name="amount" type="number" min={1} required placeholder="Amount Paid (₦)" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <select name="method" className="rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="cash">Cash</option>
                </select>
              </div>
              <input name="reference" required placeholder="Transfer Reference / Teller No." className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Receipt File (Image/PDF, max 5MB)</label>
                <input name="receipt_file" type="file" accept="image/*,.pdf" className="block w-full text-xs" />
              </div>
              <button type="submit" className="rounded-xl bg-[var(--brand-green)] px-4 py-2 text-xs font-semibold text-white">
                Submit Payment Receipt
              </button>
            </form>
            <div className="border-t border-slate-100 pt-3 space-y-1.5 text-xs">
              {(payments ?? []).map((p) => (
                <div key={p.id} className="flex justify-between">
                  <span>#{p.receipt_no} — ₦{Number(p.amount).toLocaleString()}</span>
                  <span className="capitalize text-slate-500">{p.status.replace('_', ' ')}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-slate-900">Edit School Profile &amp; Password</h2>
            <form action={updateSchoolProfileAction} className="mt-3 space-y-2.5">
              <input name="name" required defaultValue={school.name} placeholder="School Name" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <input name="address" required defaultValue={school.address} placeholder="Address" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <div className="grid grid-cols-2 gap-2">
                <input name="head_name" required defaultValue={school.head_name} placeholder="Head of School" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <input name="contact_person" required defaultValue={school.contact_person} placeholder="Contact Person" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input name="phone" required defaultValue={school.phone} placeholder="Phone" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <input name="email" type="email" required defaultValue={school.email} placeholder="Email" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input name="new_password" type="password" placeholder="New Strong Password (optional)" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <input name="confirm_password" type="password" placeholder="Confirm New Password" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <button type="submit" className="rounded-xl bg-[var(--brand-navy)] px-4 py-2 text-xs font-semibold text-white">
                Save School Profile
              </button>
            </form>
          </section>
        </div>

        {/* Registered Students (Edit / Remove) & Published Results */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">Registered Students &amp; Published Results</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Student</th>
                  <th className="py-2 pr-3">Gender</th>
                  <th className="py-2 pr-3">Age</th>
                  <th className="py-2 pr-3">Class</th>
                  <th className="py-2 pr-3">Subject</th>
                  <th className="py-2 pr-3">Result / Certificate</th>
                  <th className="py-2">Edit / Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(students ?? []).map((st) => {
                  const res = (scores ?? []).find((sc) => sc.student_id === st.id);
                  return (
                    <tr key={st.id}>
                      <td className="py-2 pr-3 font-semibold text-slate-900">{st.student_name}</td>
                      <td className="py-2 pr-3 capitalize">{st.gender}</td>
                      <td className="py-2 pr-3">{st.student_age ?? '—'}</td>
                      <td className="py-2 pr-3">{st.student_class ?? st.age_or_class}</td>
                      <td className="py-2 pr-3">{st.subject_name}</td>
                      <td className="py-2 pr-3">
                        {res ? (
                          <div className="space-y-0.5">
                            <p>
                              Score: {res.score} {res.grade ? `(${res.grade})` : ''} · Rank #{res.rank ?? '—'}
                            </p>
                            {res.certificate_url && (
                              <a href={res.certificate_url} target="_blank" rel="noreferrer" className="text-[var(--brand-green)] font-semibold underline">
                                Download JPG Certificate
                              </a>
                            )}
                            {res.certificate_delivery === 'physical' && (
                              <p className="text-slate-600">
                                Physical Certificate: {res.physical_collected ? 'Collected' : 'Ready for Collection'}
                              </p>
                            )}
                          </div>
                        ) : (
                          'Pending'
                        )}
                      </td>
                      <td className="py-2">
                        <div className="flex flex-col gap-1.5">
                          <form action={updateStudentAction} className="flex flex-wrap gap-1">
                            <input type="hidden" name="student_id" value={st.id} />
                            <input name="student_name" defaultValue={st.student_name} className="w-28 rounded border border-slate-300 px-1.5 py-0.5" />
                            <select name="gender" defaultValue={st.gender} className="rounded border border-slate-300 px-1 py-0.5">
                              <option value="male">M</option>
                              <option value="female">F</option>
                            </select>
                            <input name="student_age" type="number" defaultValue={st.student_age ?? ''} placeholder="Age" className="w-12 rounded border border-slate-300 px-1 py-0.5" />
                            <input name="student_class" defaultValue={st.student_class ?? ''} placeholder="Class" className="w-16 rounded border border-slate-300 px-1 py-0.5" />
                            <input name="subject_name" defaultValue={st.subject_name} placeholder="Subject" className="w-20 rounded border border-slate-300 px-1 py-0.5" />
                            <button type="submit" className="rounded bg-slate-800 px-2 py-0.5 font-semibold text-white">
                              Save
                            </button>
                          </form>
                          <form action={deleteStudentAction}>
                            <input type="hidden" name="student_id" value={st.id} />
                            <button type="submit" className="rounded bg-red-50 px-2 py-0.5 font-semibold text-red-700 hover:bg-red-100">
                              Remove
                            </button>
                          </form>
                        </div>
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
