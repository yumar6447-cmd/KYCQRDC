import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { PortalShell } from '@/components/PortalShell';
import {
  createOfficeAction,
  removeOfficeAction,
  assignTenureAction,
  assignTaskAction,
  reviewExecutiveReportAction,
  createSubCommitteeAction,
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

  const [{ data: offices }, { data: members }, { data: reports }] = await Promise.all([
    supabase.from('roles_and_offices').select('id, name_en').eq('is_active', true).order('sort_order'),
    supabase.from('profiles').select('id, full_name').eq('status', 'active').order('full_name'),
    supabase
      .from('executive_reports')
      .select('*, profiles!executive_reports_author_id_fkey ( full_name ), roles_and_offices ( name_en )')
      .eq('status', 'submitted')
      .order('created_at', { ascending: false }),
  ]);

  return (
    <PortalShell title="Executives, Tasks & Reports" roleBadge="Super Admin" userName={profile.full_name}>
      <div className="mb-4">
        <Link href="/admin" className="text-xs font-semibold text-[var(--brand-green)] hover:underline">
          ← Back to Admin Dashboard
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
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
              <option value="">Select Office...</option>
              {(offices ?? []).map((o) => (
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
                <div key={o.id} className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-800">{o.name_en}</span>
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

          <div className="border-t border-slate-100 pt-4">
            <h2 className="text-base font-bold text-slate-900">Create Sub-Committee</h2>
            <form action={createSubCommitteeAction} className="mt-3 space-y-2.5">
              <input name="name" required placeholder="Sub-committee Name" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <select name="leader_id" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="">Select Leader (optional)...</option>
                {(members ?? []).map((m) => (
                  <option key={m.id} value={m.id}>{m.full_name}</option>
                ))}
              </select>
              <button type="submit" className="rounded-xl bg-[var(--brand-green)] px-4 py-2 text-xs font-semibold text-white">
                Create Sub-Committee
              </button>
            </form>
          </div>
        </section>

        {/* Assign Task */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">Assign Task</h2>
          <form action={assignTaskAction} className="mt-3 space-y-2.5">
            <select name="assigned_to_profile_id" required className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
              <option value="">Assign To...</option>
              {(members ?? []).map((m) => (
                <option key={m.id} value={m.id}>{m.full_name}</option>
              ))}
            </select>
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
