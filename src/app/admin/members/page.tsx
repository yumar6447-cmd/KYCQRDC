import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { PortalShell } from '@/components/PortalShell';
import {
  approveApplicationAction,
  rejectApplicationAction,
  updateMemberStatusAction,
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

  const [{ data: applications }, { data: members }] = await Promise.all([
    supabase
      .from('member_applications')
      .select('*')
      .eq('status', 'pending')
      .order('created_at', { ascending: true }),
    supabase
      .from('profiles')
      .select('id, full_name, membership_no, email, phone, status, role_type')
      .order('created_at', { ascending: false })
      .limit(50),
  ]);

  return (
    <PortalShell title="Member Applications & Records" roleBadge="Super Admin" userName={profile.full_name}>
      <div className="mb-4">
        <Link href="/admin" className="text-xs font-semibold text-[var(--brand-green)] hover:underline">
          ← Back to Admin Dashboard
        </Link>
      </div>

      <div className="space-y-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">Pending Member Applications</h2>
          <div className="mt-4 space-y-4">
            {(applications ?? []).map((app) => (
              <div key={app.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-slate-900">{app.full_name}</p>
                    <p className="text-xs text-slate-600">
                      {app.email} · {app.phone} · DOB: {app.dob} ({app.gender})
                    </p>
                    {app.is_under_18 && (
                      <p className="mt-1 text-xs font-semibold text-amber-800">
                        Under-18 Guardian: {app.guardian_name} ({app.guardian_phone})
                      </p>
                    )}
                    <p className="mt-2 text-xs text-slate-700">{app.reason_for_joining}</p>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <form action={approveApplicationAction}>
                    <input type="hidden" name="application_id" value={app.id} />
                    <button
                      type="submit"
                      className="rounded-lg bg-[var(--brand-green)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-green-dark)]"
                    >
                      Approve &amp; Send Invite
                    </button>
                  </form>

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

        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">Registered Members</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">ID No.</th>
                  <th className="py-2 pr-3">Name</th>
                  <th className="py-2 pr-3">Email</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(members ?? []).map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 pr-3 font-mono">{m.membership_no ?? '—'}</td>
                    <td className="py-2.5 pr-3 font-semibold text-slate-900">{m.full_name}</td>
                    <td className="py-2.5 pr-3 text-slate-600">{m.email}</td>
                    <td className="py-2.5 pr-3 capitalize">{m.status}</td>
                    <td className="py-2.5">
                      <div className="flex flex-wrap gap-1.5">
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
