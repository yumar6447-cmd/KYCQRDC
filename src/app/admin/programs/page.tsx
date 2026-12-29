import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { PortalShell } from '@/components/PortalShell';
import { ADMIN_PORTAL_MENU } from '@/lib/navigation/portal-menus';
import { CsvImportForm } from '@/components/CsvImportForm';
import {
  decideSchoolAction,
  createDirectSchoolAction,
  importSchoolsCsvAction,
  createProgramAction,
  updateProgramAction,
  removeProgramAction,
  createVenueAction,
  updateVenueAction,
  removeVenueAction,
  addProgramSubjectAction,
  removeProgramSubjectAction,
  toggleSchoolDiscountAction,
  decideSchoolProgramRequestAction,
  saveJudgeScoreAction,
  saveCertificateAction,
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

  const db = createAdminClient() ?? supabase;
  const [
    { data: pendingSchools },
    { data: approvedSchools },
    { data: programs },
    { data: venues },
    { data: subjects },
    { data: requests },
    { data: students },
  ] = await Promise.all([
    db.from('schools').select('*').eq('status', 'pending').order('created_at'),
    db.from('schools').select('id, name, email, has_system_discount').eq('status', 'approved').order('name'),
    db
      .from('programs')
      .select('id, title_en, program_type, base_fee, student_registration_fee, max_students_per_school, min_age, max_age, allowed_classes, start_date, registration_deadline, is_yearly')
      .order('created_at', { ascending: false }),
    db.from('venues').select('*').order('name'),
    db.from('program_subjects').select('*, programs ( title_en )').order('name'),
    db
      .from('school_program_requests')
      .select('*, schools ( name ), programs ( title_en )')
      .eq('status', 'requested'),
    db
      .from('program_students')
      .select('id, student_name, program_id, subject_name, schools ( name )')
      .order('created_at', { ascending: false })
      .limit(50),
  ]);

  return (
    <PortalShell title="Schools, Programs, Subjects, Scores & Certificates" roleBadge="Super Admin" userName={profile.full_name} menuItems={ADMIN_PORTAL_MENU}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link href="/admin" className="text-xs font-semibold text-[var(--brand-green)] hover:underline">
          ← Back to Admin Dashboard
        </Link>
        <Link
          href="/admin/programs/manage"
          className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
        >
          Open Programs Manager (Search, Archive &amp; Restore) →
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Full-Width Programs & Projects List (View, Edit & Remove) */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-2">
          <h2 className="text-base font-bold text-slate-900">
            Projects &amp; Programs List ({(programs ?? []).length}) — Edit or Remove
          </h2>
          <div className="mt-3 space-y-2.5 text-xs">
            {(programs ?? []).map((p) => (
              <div key={p.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                <form action={updateProgramAction} className="flex flex-wrap items-center gap-2">
                  <input type="hidden" name="program_id" value={p.id} />
                  <input
                    name="title_en"
                    required
                    defaultValue={p.title_en}
                    className="flex-1 min-w-[180px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold"
                  />
                  <input
                    name="base_fee"
                    type="number"
                    defaultValue={p.base_fee}
                    title="School Fee (₦)"
                    className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                  />
                  <input
                    name="student_registration_fee"
                    type="number"
                    defaultValue={p.student_registration_fee}
                    title="Student Reg Fee (₦)"
                    className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                  />
                  <input
                    name="max_students_per_school"
                    type="number"
                    defaultValue={p.max_students_per_school ?? ''}
                    placeholder="Max"
                    className="w-16 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                  />
                  <button type="submit" className="rounded-lg bg-slate-800 px-3 py-1.5 font-semibold text-white">
                    Save Changes
                  </button>
                </form>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                  <span>
                    Type: <strong className="uppercase">{p.program_type}</strong> {p.is_yearly ? '· Yearly' : ''}
                    {p.start_date ? ` · Start: ${p.start_date}` : ''}
                    {p.registration_deadline ? ` · Deadline: ${p.registration_deadline}` : ''}
                    {p.min_age || p.max_age ? ` · Age: ${p.min_age ?? 0}-${p.max_age ?? '∞'}` : ''}
                    {p.allowed_classes ? ` · Classes: ${p.allowed_classes}` : ''}
                  </span>
                  <form action={removeProgramAction}>
                    <input type="hidden" name="program_id" value={p.id} />
                    <button type="submit" className="rounded-lg bg-red-50 px-3 py-1 font-semibold text-red-700 hover:bg-red-100">
                      Remove Program
                    </button>
                  </form>
                </div>
              </div>
            ))}
            {(programs ?? []).length === 0 && (
              <p className="text-slate-500">No projects or programs created yet. Add one below.</p>
            )}
          </div>
        </section>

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
            <CsvImportForm action={importSchoolsCsvAction} buttonLabel="Upload & Import Schools" />
          </div>
        </section>

        {/* Pending Schools & Discount Assignment */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">Pending School Registrations</h2>
            <div className="mt-3 space-y-3">
              {(pendingSchools ?? []).map((s) => (
                <div key={s.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-2">
                  <p className="font-bold text-slate-900">
                    {s.name} {s.name_ar ? `(${s.name_ar})` : ''} {s.school_type ? `· ${s.school_type}` : ''}
                  </p>
                  <p className="text-slate-600">
                    Address: {s.address}{s.area ? `, ${s.area}` : ''}{s.lga ? `, ${s.lga}` : ''} · Teachers: {s.teachers_count ?? 0} · Students: {s.student_count_estimate}
                  </p>
                  <p className="text-slate-600">
                    Head: {s.head_name} ({s.head_phone ?? s.phone}, {s.head_email ?? s.email})
                  </p>
                  <p className="text-slate-600">
                    Contact: {s.contact_person} {s.contact_position ? `(${s.contact_position})` : ''} · {s.phone} · WhatsApp: {s.contact_whatsapp ?? '—'} · {s.contact_email ?? s.email}
                  </p>
                  <p className="text-slate-700 font-semibold">
                    Payment: ₦{Number(s.payment_amount ?? 0).toLocaleString()} via {s.payment_method ?? '—'} ({s.payment_date ?? '—'})
                    {s.payment_receipt_url && (
                      <>
                        {' · '}
                        <a href={s.payment_receipt_url} target="_blank" rel="noreferrer" className="text-[var(--brand-green)] underline">
                          View Receipt
                        </a>
                      </>
                    )}
                  </p>
                  {s.rules_agreed && (
                    <p className="text-emerald-800">
                      Rules Agreed by {s.representative_name} on {s.agreement_date}
                    </p>
                  )}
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
            </div>
          </div>
        </section>

        {/* Add / Remove Project or Program */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">Add Project / Program</h2>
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
            <h3 className="font-bold text-slate-900">Active Projects / Programs (Edit or Remove)</h3>
            {(programs ?? []).map((p) => (
              <div key={p.id} className="rounded-lg bg-slate-50 p-2.5 space-y-1.5">
                <form action={updateProgramAction} className="flex flex-wrap items-center gap-1.5">
                  <input type="hidden" name="program_id" value={p.id} />
                  <input name="title_en" defaultValue={p.title_en} className="flex-1 min-w-[140px] rounded border border-slate-300 bg-white px-2 py-1 font-semibold" />
                  <input name="base_fee" type="number" defaultValue={p.base_fee} title="School Fee" className="w-20 rounded border border-slate-300 bg-white px-2 py-1" />
                  <input name="student_registration_fee" type="number" defaultValue={p.student_registration_fee} title="Student Fee" className="w-20 rounded border border-slate-300 bg-white px-2 py-1" />
                  <input name="max_students_per_school" type="number" defaultValue={p.max_students_per_school ?? ''} placeholder="Max" className="w-14 rounded border border-slate-300 bg-white px-2 py-1" />
                  <button type="submit" className="rounded bg-slate-800 px-2.5 py-1 font-semibold text-white">Save</button>
                </form>
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>{p.is_yearly ? 'Yearly Program' : p.program_type}</span>
                  <form action={removeProgramAction}>
                    <input type="hidden" name="program_id" value={p.id} />
                    <button type="submit" className="rounded bg-red-50 px-2.5 py-0.5 font-semibold text-red-700 hover:bg-red-100">
                      Remove Program
                    </button>
                  </form>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Add Subjects for Each Project / Program & School Requests */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">Add Subject for Each Project / Program</h2>
            <form action={addProgramSubjectAction} className="mt-3 space-y-2.5">
              <select name="program_id" required className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="">Select Project / Program...</option>
                {(programs ?? []).map((p) => (
                  <option key={p.id} value={p.id}>{p.title_en}</option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input name="name" required placeholder="Subject Name (e.g. Hizb 60)" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <input name="category" placeholder="Category (optional)" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <button type="submit" className="rounded-xl bg-[var(--brand-navy)] px-4 py-2 text-xs font-semibold text-white">
                Add Subject
              </button>
            </form>
            <div className="mt-3 space-y-1.5 text-xs">
              {(subjects ?? []).map((sub) => {
                const prog = sub.programs as { title_en?: string } | null;
                return (
                  <div key={sub.id} className="flex items-center justify-between rounded bg-slate-50 px-2.5 py-1.5">
                    <span>
                      <strong>{sub.name}</strong> {sub.category ? `(${sub.category})` : ''} — {prog?.title_en}
                    </span>
                    <form action={removeProgramSubjectAction}>
                      <input type="hidden" name="subject_id" value={sub.id} />
                      <button type="submit" className="text-red-700 font-semibold">Remove</button>
                    </form>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <h3 className="text-sm font-bold text-slate-900">School Program Join Requests</h3>
            <div className="mt-2 space-y-2.5">
              {(requests ?? []).map((r) => {
                const sch = r.schools as { name?: string } | null;
                const prog = r.programs as { title_en?: string } | null;
                return (
                  <div key={r.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-2">
                    <p className="font-bold text-slate-900">{sch?.name} — {prog?.title_en}</p>
                    <form action={decideSchoolProgramRequestAction} className="space-y-2">
                      <input type="hidden" name="request_id" value={r.id} />
                      <div className="grid grid-cols-2 gap-2">
                        <input name="assigned_total_amount" type="number" min={0} placeholder="Total Amount (₦)" className="rounded border border-slate-300 bg-white px-2 py-1" />
                        <input name="max_students_override" type="number" min={1} placeholder="Max Students" className="rounded border border-slate-300 bg-white px-2 py-1" />
                      </div>
                      <div className="flex gap-1.5">
                        <button name="status" value="accepted" type="submit" className="rounded bg-[var(--brand-green)] px-2.5 py-1 font-semibold text-white">Accept</button>
                        <button name="status" value="rejected" type="submit" className="rounded bg-[var(--brand-red)] px-2.5 py-1 font-semibold text-white">Reject</button>
                      </div>
                    </form>
                  </div>
                );
              })}
              {(requests ?? []).length === 0 && <p className="text-xs text-slate-500">No pending requests.</p>}
            </div>
          </div>
        </section>

        {/* SEPARATED: Judges' Score & Grade Entry */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">Judges&apos; Score &amp; Grade Entry</h2>
          <p className="text-xs text-slate-500 mt-0.5">Enter subject, score, grade, and ranking for participating students.</p>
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
            <div className="grid grid-cols-2 gap-2">
              <input name="subject_name" required placeholder="Subject (e.g. Hizb 60)" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <input name="judge_name" placeholder="Judge Name" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input name="score" type="number" step="0.1" required placeholder="Score (e.g. 95)" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <input name="grade" required placeholder="Grade (e.g. A / 1st)" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <input name="rank" type="number" min={1} placeholder="Rank" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input type="checkbox" name="is_published" defaultChecked /> Publish Result to School
            </label>
            <button type="submit" className="rounded-xl bg-[var(--brand-green)] px-4 py-2 text-xs font-semibold text-white">
              Save Score &amp; Grade
            </button>
          </form>
        </section>

        {/* SEPARATED: Certificate Entry (Online JPG or Physical Collection) */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">Certificate Entry (Online JPG / Physical)</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Upload a student&apos;s JPG certificate for online presentation, or mark physical certificate collection.
          </p>
          <form action={saveCertificateAction} className="mt-3 space-y-2.5">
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
            <select name="certificate_delivery" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
              <option value="online">Online Presentation (Upload JPG)</option>
              <option value="physical">Physical Presentation</option>
            </select>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Certificate Image (JPG format, for Online presentation)
              </label>
              <input name="certificate_file" type="file" accept="image/jpeg,image/jpg" className="block w-full text-xs" />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input type="checkbox" name="physical_collected" /> Physical Certificate Collected
            </label>
            <button type="submit" className="rounded-xl bg-[var(--brand-navy)] px-4 py-2 text-xs font-semibold text-white">
              Save Certificate
            </button>
          </form>
        </section>

        {/* Operations & Administration: Venues / Sites (Add, Edit, Remove) */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4 lg:col-span-2">
          <h2 className="text-base font-bold text-slate-900">Operations &amp; Administration (Venues &amp; Sites)</h2>
          <form action={createVenueAction} className="grid gap-2 sm:grid-cols-4">
            <input name="name" required placeholder="Venue / Site Name" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
            <input name="address" placeholder="Address" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
            <input name="capacity" type="number" min={1} placeholder="Capacity" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
            <button type="submit" className="rounded-xl bg-[var(--brand-green)] px-4 py-2 text-xs font-semibold text-white">
              Add Venue / Site
            </button>
          </form>
          <div className="space-y-2 text-xs">
            {(venues ?? []).map((v) => (
              <div key={v.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-2.5">
                <form action={updateVenueAction} className="flex flex-wrap flex-1 items-center gap-2">
                  <input type="hidden" name="venue_id" value={v.id} />
                  <input name="name" required defaultValue={v.name} className="rounded border border-slate-300 bg-white px-2 py-1 font-semibold" />
                  <input name="address" defaultValue={v.address ?? ''} placeholder="Address" className="flex-1 rounded border border-slate-300 bg-white px-2 py-1" />
                  <input name="capacity" type="number" defaultValue={v.capacity ?? ''} placeholder="Capacity" className="w-20 rounded border border-slate-300 bg-white px-2 py-1" />
                  <button type="submit" className="rounded bg-slate-800 px-2.5 py-1 font-semibold text-white">Save</button>
                </form>
                <form action={removeVenueAction}>
                  <input type="hidden" name="venue_id" value={v.id} />
                  <button type="submit" className="rounded bg-red-50 px-2.5 py-1 font-semibold text-red-700">Remove</button>
                </form>
              </div>
            ))}
          </div>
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
