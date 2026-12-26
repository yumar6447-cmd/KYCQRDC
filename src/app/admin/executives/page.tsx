import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { PortalShell } from '@/components/PortalShell';
import {
  createOfficeAction,
  updateOfficeAction,
  removeOfficeAction,
  assignTenureAction,
  changeExecutivePositionAction,
  removeExecutiveAction,
  assignTaskAction,
  reviewExecutiveReportAction,
  createSubCommitteeAction,
  updateSubCommitteeAction,
  removeSubCommitteeAction,
} from './actions';

async function AdminExecutivesContent() {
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

  const [{ data: offices }, { data: members }, { data: activeTenures }, { data: subCommittees }, { data: reports }] = await Promise.all([
    supabase.from('roles_and_offices').select('id, name_en').eq('is_active', true).order('sort_order'),
    supabase.from('profiles').select('id, full_name').eq('status', 'active').order('full_name'),
    supabase
      .from('office_tenures')
      .select('*, profiles ( id, full_name, email, phone ), roles_and_offices ( id, name_en )')
      .eq('is_active', true)
      .order('created_at', { ascending: false }),
    supabase
      .from('sub_committees')
      .select('*, leader:profiles!sub_committees_leader_id_fkey ( full_name ), sub_committee_members ( id, profiles ( full_name, email ) )')
      .eq('is_active', true)
      .order('created_at', { ascending: false }),
    supabase
      .from('executive_reports')
      .select('*, profiles!executive_reports_author_id_fkey ( full_name ), roles_and_offices ( name_en )')
      .eq('status', 'submitted')
      .order('created_at', { ascending: false }),
  ]);

  const occupiedOfficeIds = new Set(
    (activeTenures ?? []).map((t) => (t.roles_and_offices as { id?: string } | null)?.id).filter(Boolean)
  );
  const availableOffices = (offices ?? []).filter((o) => !occupiedOfficeIds.has(o.id));

  return (
    <PortalShell title="Executives, Tasks & Reports" roleBadge="Super Admin" userName={profile.full_name}>
      <div className="mb-4">
        <Link href="/admin" className="text-xs font-semibold text-[var(--brand-green)] hover:underline">
          ← Back to Admin Dashboard
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Current Executive List (Full Details, Change Position, Remove) */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-2">
          <h2 className="text-base font-bold text-slate-900">Current Executive List &amp; Positions</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Executive</th>
                  <th className="py-2 pr-3">Contact</th>
                  <th className="py-2 pr-3">Current Position &amp; Term</th>
                  <th className="py-2 pr-3">Change Position</th>
                  <th className="py-2">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(activeTenures ?? []).map((t) => {
                  const emp = t.profiles as { id: string; full_name: string; email: string; phone: string | null } | null;
                  const off = t.roles_and_offices as { id: string; name_en: string } | null;
                  const occupiedOfficeIds = new Set(
    (activeTenures ?? []).map((t) => (t.roles_and_offices as { id?: string } | null)?.id).filter(Boolean)
  );
  const availableOffices = (offices ?? []).filter((o) => !occupiedOfficeIds.has(o.id));

  return (
                    <tr key={t.id}>
                      <td className="py-2.5 pr-3 font-semibold text-slate-900">{emp?.full_name}</td>
                      <td className="py-2.5 pr-3 text-slate-600">
                        <p>{emp?.email}</p>
                        <p className="text-[11px]">{emp?.phone ?? '—'}</p>
                      </td>
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-[var(--brand-green)]">{off?.name_en}</p>
                        <p className="text-[11px] text-slate-500">
                          Term {t.term_number} ({t.appointment}) · {t.start_date} → {t.end_date}
                        </p>
                      </td>
                      <td className="py-2.5 pr-3">
                        <form action={changeExecutivePositionAction} className="flex items-center gap-1">
                          <input type="hidden" name="tenure_id" value={t.id} />
                          <select name="office_id" defaultValue={off?.id ?? ''} className="rounded border border-slate-300 px-2 py-1">
                            <option value={off?.id ?? ''}>{off?.name_en ?? 'Current'}</option>
                            {availableOffices.map((o) => (
                              <option key={o.id} value={o.id}>{o.name_en}</option>
                            ))}
                          </select>
                          <button type="submit" className="rounded bg-[var(--brand-navy)] px-2 py-1 font-semibold text-white">
                            Update
                          </button>
                        </form>
                      </td>
                      <td className="py-2.5">
                        <form action={removeExecutiveAction}>
                          <input type="hidden" name="tenure_id" value={t.id} />
                          <input type="hidden" name="profile_id" value={emp?.id ?? ''} />
                          <button type="submit" className="rounded bg-red-50 px-2.5 py-1 font-semibold text-red-700 hover:bg-red-100">
                            Remove
                          </button>
                        </form>
                      </td>
                    </tr>
                  );
                })}
                {(activeTenures ?? []).length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-3 text-slate-500">No active executives assigned yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Assign Executive Tenure */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">Assign Executive Office Tenure</h2>
          <p className="text-xs text-slate-500 mt-0.5">2-year tenure, maximum 2 consecutive terms.</p>
          <form action={assignTenureAction} className="mt-4 space-y-3">
            <select name="profile_id" required className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
              <option value="">Select Member...</option>
              {(members ?? []).map((m) => (
                <option key={m.id} value={m.id}>{m.full_name}</option>
              ))}
            </select>
            <select name="office_id" required className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
              <option value="">Select Available Office...</option>
              {availableOffices.map((o) => (
                <option key={o.id} value={o.id}>{o.name_en}</option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <select name="term_number" className="rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="1">Term 1</option>
                <option value="2">Term 2 (Max)</option>
              </select>
              <select name="appointment" className="rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="elected">Elected</option>
                <option value="appointed">Appointed</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input name="start_date" type="date" required className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <input name="end_date" type="date" required className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <button type="submit" className="rounded-xl bg-[var(--brand-green)] px-4 py-2 text-xs font-semibold text-white">
              Assign Tenure
            </button>
          </form>
        </section>

        {/* Add New Office & Sub-Committee */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-6">
          <div>
            <h2 className="text-base font-bold text-slate-900">Manage Executive Offices</h2>
            <form action={createOfficeAction} className="mt-3 space-y-2.5">
              <input name="name_en" required placeholder="Office Name" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <input name="duties_en" placeholder="Duties summary" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <button type="submit" className="rounded-xl bg-[var(--brand-navy)] px-4 py-2 text-xs font-semibold text-white">
                Add Office
              </button>
            </form>
            <div className="mt-4 space-y-1.5 max-h-44 overflow-y-auto border-t border-slate-100 pt-3">
              {(offices ?? []).map((o) => (
                <div key={o.id} className="flex items-center justify-between gap-2 text-xs">
                  <form action={updateOfficeAction} className="flex flex-1 items-center gap-1.5">
                    <input type="hidden" name="office_id" value={o.id} />
                    <input name="name_en" defaultValue={o.name_en} className="flex-1 rounded border border-slate-300 px-2 py-0.5 font-medium text-slate-800" />
                    <button type="submit" className="rounded bg-slate-800 px-2 py-0.5 font-semibold text-white">
                      Save
                    </button>
                  </form>
                  <form action={removeOfficeAction}>
                    <input type="hidden" name="office_id" value={o.id} />
                    <button type="submit" className="rounded bg-red-50 px-2 py-0.5 font-semibold text-red-700 hover:bg-red-100">
                      Remove
                    </button>
                  </form>
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4 space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Create Sub-Committee (Select Multiple Members)</h2>
              <form action={createSubCommitteeAction} className="mt-3 space-y-2.5">
                <input name="name" required placeholder="Sub-committee Name" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <input name="description" placeholder="Description (optional)" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                <select name="leader_id" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  <option value="">Select Leader (optional)...</option>
                  {(members ?? []).map((m) => (
                    <option key={m.id} value={m.id}>{m.full_name}</option>
                  ))}
                </select>
                <div>
                  <p className="text-xs font-semibold text-slate-700 mb-1">Select Members:</p>
                  <div className="max-h-32 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2.5 space-y-1 text-xs">
                    {(members ?? []).map((m) => (
                      <label key={m.id} className="flex items-center gap-2">
                        <input type="checkbox" name="member_ids" value={m.id} />
                        <span>{m.full_name}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <button type="submit" className="rounded-xl bg-[var(--brand-green)] px-4 py-2 text-xs font-semibold text-white">
                  Create Sub-Committee
                </button>
              </form>
            </div>

            <div className="border-t border-slate-100 pt-3 space-y-2.5 text-xs">
              <h3 className="font-bold text-slate-900">Sub-Committee List &amp; Members (Edit / Remove)</h3>
              {(subCommittees ?? []).map((sc) => {
                const scMembers = (sc.sub_committee_members ?? []) as { id: string; profiles: { full_name?: string } | null }[];
                const occupiedOfficeIds = new Set(
    (activeTenures ?? []).map((t) => (t.roles_and_offices as { id?: string } | null)?.id).filter(Boolean)
  );
  const availableOffices = (offices ?? []).filter((o) => !occupiedOfficeIds.has(o.id));

  return (
                  <div key={sc.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                    <form action={updateSubCommitteeAction} className="space-y-1.5">
                      <input type="hidden" name="sub_committee_id" value={sc.id} />
                      <div className="grid grid-cols-2 gap-1.5">
                        <input name="name" required defaultValue={sc.name} className="rounded border border-slate-300 bg-white px-2 py-1 font-semibold" />
                        <select name="leader_id" defaultValue={sc.leader_id ?? ''} className="rounded border border-slate-300 bg-white px-2 py-1">
                          <option value="">No Leader</option>
                          {(members ?? []).map((m) => (
                            <option key={m.id} value={m.id}>{m.full_name}</option>
                          ))}
                        </select>
                      </div>
                      <div className="flex gap-1.5">
                        <input name="description" defaultValue={sc.description ?? ''} placeholder="Description" className="flex-1 rounded border border-slate-300 bg-white px-2 py-1" />
                        <button type="submit" className="rounded bg-slate-800 px-2.5 py-1 font-semibold text-white">
                          Save
                        </button>
                      </div>
                    </form>
                    <div className="flex items-center justify-between gap-2 text-slate-600">
                      <p>
                        <strong>Members ({scMembers.length}):</strong>{' '}
                        {scMembers.length > 0
                          ? scMembers.map((m) => m.profiles?.full_name).filter(Boolean).join(', ')
                          : 'No members assigned'}
                      </p>
                      <form action={removeSubCommitteeAction}>
                        <input type="hidden" name="sub_committee_id" value={sc.id} />
                        <button type="submit" className="rounded bg-red-50 px-2.5 py-1 font-semibold text-red-700 hover:bg-red-100">
                          Remove
                        </button>
                      </form>
                    </div>
                  </div>
                );
              })}
              {(subCommittees ?? []).length === 0 && (
                <p className="text-slate-500">No sub-committees created yet.</p>
              )}
            </div>
          </div>
        </section>

        {/* Assign Task (Multi-Member) */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">Assign Task (Select One or Multiple Members)</h2>
          <form action={assignTaskAction} className="mt-3 space-y-2.5">
            <div className="max-h-28 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2.5 space-y-1 text-xs">
              {(members ?? []).map((m) => (
                <label key={m.id} className="flex items-center gap-2">
                  <input type="checkbox" name="assigned_to_profile_ids" value={m.id} />
                  <span>{m.full_name}</span>
                </label>
              ))}
            </div>
            <input name="title" required placeholder="Task Title" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            <div className="grid grid-cols-2 gap-2">
              <select name="cadence" className="rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="ad_hoc">Ad-hoc</option>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </select>
              <input name="due_date" type="date" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <textarea name="description" rows={2} placeholder="Task details" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            <button type="submit" className="rounded-xl bg-[var(--brand-green)] px-4 py-2 text-xs font-semibold text-white">
              Assign Task
            </button>
          </form>
        </section>

        {/* Review Submitted Executive Reports */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">Submitted Executive Reports</h2>
          <div className="mt-3 space-y-3">
            {(reports ?? []).map((r) => {
              const author = r.profiles as { full_name?: string } | null;
              const office = r.roles_and_offices as { name_en?: string } | null;
              const occupiedOfficeIds = new Set(
    (activeTenures ?? []).map((t) => (t.roles_and_offices as { id?: string } | null)?.id).filter(Boolean)
  );
  const availableOffices = (offices ?? []).filter((o) => !occupiedOfficeIds.has(o.id));

  return (
                <div key={r.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-2">
                  <p className="font-bold text-slate-900">
                    {r.title} ({r.period}) — {office?.name_en}
                  </p>
                  <p className="text-slate-500">Submitted by: {author?.full_name}</p>
                  <p className="text-slate-700 whitespace-pre-line">{r.content}</p>
                  <form action={reviewExecutiveReportAction} className="space-y-2 pt-1">
                    <input type="hidden" name="report_id" value={r.id} />
                    <label className="flex items-center gap-1.5 text-xs text-slate-700">
                      <input type="checkbox" name="publish_to_members" defaultChecked={Boolean(r.is_annual_report)} />
                      <span>Approve &amp; Publish to Members</span>
                    </label>
                    <div className="flex gap-2">
                      <input name="review_notes" placeholder="Review note (optional)" className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1" />
                      <button type="submit" className="rounded-lg bg-[var(--brand-green)] px-3 py-1 font-semibold text-white">
                        Approve Report
                      </button>
                    </div>
                  </form>
                </div>
              );
            })}
            {(reports ?? []).length === 0 && (
              <p className="text-xs text-slate-500">No submitted reports awaiting review.</p>
            )}
          </div>
        </section>
      </div>
    </PortalShell>
  );
}

export default function AdminExecutivesPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <AdminExecutivesContent />
    </Suspense>
  );
}
