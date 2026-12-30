import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { PortalShell } from '@/components/PortalShell';
import { ADMIN_PORTAL_MENU } from '@/lib/navigation/portal-menus';
import { CsvImportForm } from '@/components/CsvImportForm';
import {
  approveApplicationAction,
  rejectApplicationAction,
  updateMemberStatusAction,
  updateMembershipNoAction,
  adminChangePasswordAction,
  createDirectMemberAction,
  importMembersCsvAction,
  decideProfileEditAction,
  createAdminAccountAction,
  updateAdminAccountAction,
} from './actions';

async function MembersAdminContent() {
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
  const [{ data: applications }, { data: members }, { data: editRequests }, { data: interviewSetting }] = await Promise.all([
    db
      .from('member_applications')
      .select('*')
      .in('status', ['pending', 'interview_scheduled', 'interview_completed'])
      .order('created_at', { ascending: true }),
    db
      .from('profiles')
      .select('id, user_id, full_name, membership_no, email, phone, status, role_type, nationality, occupation')
      .neq('role_type', 'school')
      .order('created_at', { ascending: false })
      .limit(500),
    db
      .from('profile_edit_requests')
      .select('*, profiles!profile_edit_requests_profile_id_fkey ( full_name, email )')
      .eq('status', 'pending')
      .order('created_at', { ascending: true }),
    db
      .from('system_settings')
      .select('value')
      .eq('key', 'interview_required_before_approval')
      .maybeSingle(),
  ]);

  const interviewRequired = (interviewSetting?.value as { enabled?: boolean } | null)?.enabled ?? true;

  const adminAccounts = (members ?? []).filter((m) => m.role_type === 'super_admin');

  return (
    <PortalShell title="Members, Schools, Admins & Login Credentials" roleBadge="Super Admin" userName={profile.full_name} menuItems={ADMIN_PORTAL_MENU}>
      <div className="mb-4">
        <Link href="/admin" className="text-xs font-semibold text-[var(--brand-green)] hover:underline">
          ← Back to Admin Dashboard
        </Link>
      </div>

      <div className="space-y-6">
        {/* Add Member Directly & CSV Import */}
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-slate-900">Add New Member Directly</h2>
            <form action={createDirectMemberAction} className="mt-3 space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <input name="membership_no" placeholder="1. Id No. (auto if blank)" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
                <input name="submitted_time" type="datetime-local" title="2. Submitted Time" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input name="full_name" required placeholder="3. Full Name *" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
                <input name="email" type="email" required placeholder="4. E-Mail *" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input name="phone" placeholder="5. Mobile Number" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
                <input name="dob" type="date" title="6. Date of Birth" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
              </div>
              <input name="address" placeholder="7. Address" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" />
              <div className="grid grid-cols-3 gap-2">
                <input name="nationality" placeholder="8. Nationality" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
                <input name="occupation" placeholder="9. Occupation" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
                <input name="password" type="text" placeholder="10. Password (auto if blank)" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
              </div>
              <textarea name="activities_note" rows={2} placeholder="11. Write short note about our Activities" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" />
              <button type="submit" className="rounded-xl bg-[var(--brand-green)] px-4 py-2 text-xs font-semibold text-white">
                Add Active Member
              </button>
            </form>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
            <h2 className="text-base font-bold text-slate-900">Import Members via CSV / Excel</h2>
            <p className="text-xs text-slate-600">
              Upload a <code>.csv</code> or <code>.xlsx</code> file with columns:{' '}
              <code>Id No.</code>, <code>Submitted Time</code>, <code>Full Name</code>, <code>E-Mail</code>,{' '}
              <code>Mobile Number</code>, <code>Date of Birth</code>, <code>Address</code>, <code>Nationality</code>,{' '}
              <code>Occupation</code>, <code>Password</code>, <code>Write short note about our Activities</code>.
            </p>
            <CsvImportForm action={importMembersCsvAction} buttonLabel="Upload & Import Members" />
          </section>
        </div>

        {/* Pending Member Profile Edit Approvals */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">Pending Member Profile Edit Approvals</h2>
          <div className="mt-3 space-y-3 text-xs">
            {(editRequests ?? []).map((er) => {
              const current = er.profiles as { full_name?: string; email?: string } | null;
              const proposed = (er.proposed_data ?? {}) as Record<string, unknown>;
              return (
                <div key={er.id} className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 space-y-2">
                  <p className="font-bold text-slate-900">
                    {current?.full_name} ({current?.email}) requested profile changes:
                  </p>
                  <p className="text-slate-700 font-mono text-[11px] break-all">
                    {JSON.stringify(proposed)} {er.new_password ? ' · + Password Change' : ''}
                  </p>
                  <div className="flex gap-2">
                    <form action={decideProfileEditAction}>
                      <input type="hidden" name="request_id" value={er.id} />
                      <input type="hidden" name="decision" value="approved" />
                      <button type="submit" className="rounded-lg bg-[var(--brand-green)] px-3 py-1 font-semibold text-white">
                        Approve Edit
                      </button>
                    </form>
                    <form action={decideProfileEditAction}>
                      <input type="hidden" name="request_id" value={er.id} />
                      <input type="hidden" name="decision" value="rejected" />
                      <button type="submit" className="rounded-lg bg-[var(--brand-red)] px-3 py-1 font-semibold text-white">
                        Reject Edit
                      </button>
                    </form>
                  </div>
                </div>
              );
            })}
            {(editRequests ?? []).length === 0 && (
              <p className="text-xs text-slate-500">No pending profile edits.</p>
            )}
          </div>
        </section>

        {/* Pending Member Applications */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">Pending Member Applications</h2>
          <div className="mt-4 space-y-4">
            {(applications ?? []).map((app) => (
              <div key={app.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-bold text-slate-900">{app.full_name}</p>
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-[var(--brand-green)] border border-emerald-200">
                        {app.status.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      {app.email} · {app.phone} · DOB: {app.dob} ({app.gender})
                    </p>
                    {app.is_under_18 && (
                      <p className="mt-1 text-xs font-semibold text-amber-800">
                        Under-18 Guardian: {app.guardian_name} ({app.guardian_phone}
                        {app.guardian_email ? `, ${app.guardian_email}` : ''})
                      </p>
                    )}
                    <p className="mt-2 text-xs text-slate-700">{app.reason_for_joining}</p>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {interviewRequired && app.status !== 'interview_completed' ? (
                    <Link
                      href="/admin/interviews"
                      className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                    >
                      Schedule / Complete Interview First →
                    </Link>
                  ) : (
                    <form action={approveApplicationAction}>
                      <input type="hidden" name="application_id" value={app.id} />
                      <button
                        type="submit"
                        className="rounded-lg bg-[var(--brand-green)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-green-dark)]"
                      >
                        Approve &amp; Send Invite
                      </button>
                    </form>
                  )}

                  <form action={rejectApplicationAction} className="flex items-center gap-2">
                    <input type="hidden" name="application_id" value={app.id} />
                    <input
                      name="decision_reason"
                      placeholder="Optional rejection reason"
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-[var(--brand-red)] px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Reject
                    </button>
                  </form>
                </div>
              </div>
            ))}
            {(applications ?? []).length === 0 && (
              <p className="text-xs text-slate-500">No pending applications.</p>
            )}
          </div>
        </section>

        {/* All Member & Executive Accounts (Passwords are always hidden for security) */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">
            All Member &amp; Executive Accounts — Details &amp; IDs
          </h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">ID No.</th>
                  <th className="py-2 pr-3">Name &amp; Role</th>
                  <th className="py-2 pr-3">Login Email</th>
                  <th className="py-2 pr-3">Reset Password</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(members ?? []).map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 pr-3">
                      <form action={updateMembershipNoAction} className="flex items-center gap-1">
                        <input type="hidden" name="profile_id" value={m.id} />
                        <input
                          name="membership_no"
                          defaultValue={m.membership_no ?? ''}
                          placeholder="KYCQRDC-..."
                          className="w-28 rounded border border-slate-300 px-1.5 py-1 font-mono text-[11px]"
                        />
                        <button type="submit" className="rounded bg-slate-100 px-1.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200">
                          Save
                        </button>
                      </form>
                    </td>
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold text-slate-900">{m.full_name}</p>
                      <p className="text-[11px] uppercase text-slate-500">{m.role_type.replace('_', ' ')} · {m.phone ?? '—'}</p>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-700">
                      <p>{m.email}</p>
                      <p className="text-[11px] text-slate-400">Password hidden</p>
                    </td>
                    <td className="py-2.5 pr-3">
                      {m.user_id ? (
                        <form action={adminChangePasswordAction} className="flex items-center gap-1">
                          <input type="hidden" name="user_id" value={m.user_id} />
                          <input
                            name="new_password"
                            type="password"
                            minLength={8}
                            required
                            placeholder="New password (8+)"
                            className="w-32 rounded border border-slate-300 px-1.5 py-1 font-mono text-[11px]"
                          />
                          <button type="submit" className="rounded bg-[var(--brand-navy)] px-2 py-1 text-[11px] font-semibold text-white">
                            Set
                          </button>
                        </form>
                      ) : (
                        <span className="text-slate-400">No auth user</span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 capitalize">{m.status}</td>
                    <td className="py-2.5">
                      <div className="flex flex-wrap gap-1">
                        {m.status !== 'active' && (
                          <form action={updateMemberStatusAction}>
                            <input type="hidden" name="profile_id" value={m.id} />
                            <input type="hidden" name="status" value="active" />
                            <button type="submit" className="rounded bg-emerald-50 px-2 py-1 text-emerald-700 font-semibold">
                              Reinstate
                            </button>
                          </form>
                        )}
                        {m.status === 'active' && (
                          <form action={updateMemberStatusAction}>
                            <input type="hidden" name="profile_id" value={m.id} />
                            <input type="hidden" name="status" value="suspended" />
                            <button type="submit" className="rounded bg-amber-50 px-2 py-1 text-amber-800 font-semibold">
                              Suspend
                            </button>
                          </form>
                        )}
                        {m.status !== 'removed' && (
                          <form action={updateMemberStatusAction}>
                            <input type="hidden" name="profile_id" value={m.id} />
                            <input type="hidden" name="status" value="removed" />
                            <button type="submit" className="rounded bg-red-50 px-2 py-1 text-red-700 font-semibold">
                              Remove
                            </button>
                          </form>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Add or Edit Another Super Admin Account */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">Add or Edit Super Admin Accounts</h2>
            <form action={createAdminAccountAction} className="mt-3 grid gap-2 sm:grid-cols-4">
              <input name="full_name" required placeholder="Admin Full Name" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
              <input name="email" type="email" required placeholder="Admin Email" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
              <input name="password" type="text" minLength={8} required placeholder="Password (8+ chars)" className="rounded-xl border border-slate-300 px-3 py-2 text-xs" />
              <button type="submit" className="rounded-xl bg-[var(--brand-green)] px-4 py-2 text-xs font-semibold text-white">
                Add Super Admin
              </button>
            </form>
          </div>
          <div className="space-y-2 border-t border-slate-100 pt-3">
            {adminAccounts.map((adm) => (
              <form key={adm.id} action={updateAdminAccountAction} className="grid gap-2 sm:grid-cols-4 items-center text-xs">
                <input type="hidden" name="profile_id" value={adm.id} />
                <input type="hidden" name="user_id" value={adm.user_id ?? ''} />
                <input name="full_name" required defaultValue={adm.full_name} className="rounded-lg border border-slate-300 px-2.5 py-1.5" />
                <input name="email" type="email" required defaultValue={adm.email} className="rounded-lg border border-slate-300 px-2.5 py-1.5" />
                <input name="password" type="text" placeholder="New password (optional)" className="rounded-lg border border-slate-300 px-2.5 py-1.5" />
                <button type="submit" className="rounded-lg bg-[var(--brand-navy)] px-3 py-1.5 font-semibold text-white">
                  Update Admin
                </button>
              </form>
            ))}
          </div>
        </section>
      </div>
    </PortalShell>
  );
}

export default function AdminMembersPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <MembersAdminContent />
    </Suspense>
  );
}
