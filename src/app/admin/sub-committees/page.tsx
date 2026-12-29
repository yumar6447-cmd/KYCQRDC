import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { PortalShell } from '@/components/PortalShell';
import { ADMIN_PORTAL_MENU } from '@/lib/navigation/portal-menus';
import { SubCommitteeChat } from '@/components/SubCommitteeChat';
import {
  createSubCommitteeAction,
  updateSubCommitteeAction,
  removeSubCommitteeAction,
} from '@/app/admin/executives/actions';
import {
  addSubCommitteeMemberAction,
  removeSubCommitteeMemberAction,
} from '@/app/member/sub-committees/actions';

async function AdminSubCommitteesContent() {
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
  const [{ data: committees }, { data: activeMembers }] = await Promise.all([
    db
      .from('sub_committees')
      .select(`
        *,
        leader:profiles!sub_committees_leader_id_fkey ( id, full_name ),
        sub_committee_members ( id, profile_id, profiles ( full_name, membership_no ) ),
        sub_committee_reports ( id, title, status, created_at )
      `)
      .eq('is_active', true)
      .order('created_at', { ascending: false }),
    db
      .from('profiles')
      .select('id, full_name, membership_no, role_type')
      .eq('status', 'active')
      .order('full_name'),
  ]);

  return (
    <PortalShell
      title="Sub-Committees & Chat Moderation"
      roleBadge="Super Admin"
      userName={profile.full_name}
      menuItems={ADMIN_PORTAL_MENU}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link href="/admin" className="text-xs font-semibold text-[var(--brand-green)] hover:underline">
          ← Back to Admin Dashboard
        </Link>
        <Link href="/admin/executives" className="text-xs font-semibold text-slate-600 hover:underline">
          Go to Executives &amp; Offices →
        </Link>
      </div>

      <div className="space-y-6">
        {/* Create Sub-Committee */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">Create New Sub-Committee</h2>
          <form action={createSubCommitteeAction} className="mt-4 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                name="name"
                required
                placeholder="Sub-Committee Name (e.g. Media & Publicity)"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <select
                name="leader_id"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Select Leader (optional)...</option>
                {(activeMembers ?? []).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.full_name} {m.membership_no ? `(${m.membership_no})` : ''}
                  </option>
                ))}
              </select>
            </div>
            <input
              name="description"
              placeholder="Purpose / description (optional)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <div>
              <p className="mb-1.5 text-xs font-semibold text-slate-700">
                Assign Members (hold Ctrl/Cmd to select multiple):
              </p>
              <select
                name="member_ids"
                multiple
                size={5}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              >
                {(activeMembers ?? []).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.full_name} ({m.role_type}) {m.membership_no ? `· ${m.membership_no}` : ''}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className="rounded-xl bg-[var(--brand-green)] px-5 py-2 text-xs font-semibold text-white"
            >
              Create Sub-Committee
            </button>
          </form>
        </section>

        {/* Sub-Committee List, Member Management & Live Chat Moderation */}
        {(committees ?? []).map((sc) => {
          const members = (sc.sub_committee_members ?? []) as {
            id: string;
            profile_id: string;
            profiles: { full_name?: string; membership_no?: string | null } | null;
          }[];
          const reports = (sc.sub_committee_reports ?? []) as {
            id: string;
            title: string;
            status: string;
          }[];

          return (
            <section key={sc.id} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <form action={updateSubCommitteeAction} className="flex-1 space-y-2">
                  <input type="hidden" name="sub_committee_id" value={sc.id} />
                  <div className="grid gap-2 sm:grid-cols-3">
                    <input
                      name="name"
                      required
                      defaultValue={sc.name}
                      className="rounded-xl border border-slate-300 px-3 py-1.5 text-sm font-bold"
                    />
                    <input
                      name="description"
                      defaultValue={sc.description ?? ''}
                      placeholder="Description"
                      className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                    />
                    <select
                      name="leader_id"
                      defaultValue={sc.leader_id ?? ''}
                      className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                    >
                      <option value="">No Leader</option>
                      {(activeMembers ?? []).map((m) => (
                        <option key={m.id} value={m.id}>
                          Leader: {m.full_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Save Changes
                  </button>
                </form>

                <form action={removeSubCommitteeAction}>
                  <input type="hidden" name="sub_committee_id" value={sc.id} />
                  <button
                    type="submit"
                    className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                  >
                    Remove Sub-Committee
                  </button>
                </form>
              </div>

              {/* Assign / Remove Members */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                <form action={addSubCommitteeMemberAction} className="flex flex-wrap items-center gap-2">
                  <input type="hidden" name="sub_committee_id" value={sc.id} />
                  <select
                    name="member_profile_id"
                    required
                    className="flex-1 min-w-[200px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="">Assign member to {sc.name}...</option>
                    {(activeMembers ?? []).map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.full_name} ({m.role_type})
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="rounded-lg bg-[var(--brand-green)] px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Assign Member
                  </button>
                </form>

                <div className="flex flex-wrap gap-1.5">
                  {members.length === 0 ? (
                    <span className="text-xs text-slate-500">No members assigned yet.</span>
                  ) : (
                    members.map((m) => (
                      <form
                        key={m.id}
                        action={removeSubCommitteeMemberAction}
                        className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] border border-slate-200"
                      >
                        <input type="hidden" name="sub_committee_id" value={sc.id} />
                        <input type="hidden" name="membership_row_id" value={m.id} />
                        <span>{m.profiles?.full_name}</span>
                        <button
                          type="submit"
                          className="font-bold text-red-600 hover:text-red-800"
                          title="Remove member immediately"
                        >
                          ×
                        </button>
                      </form>
                    ))
                  )}
                </div>
              </div>

              {/* Super Admin Live Chat Moderation */}
              <SubCommitteeChat
                subCommitteeId={sc.id}
                subCommitteeName={sc.name}
                currentProfileId={profile.id}
                isSuperAdmin={true}
              />

              {reports.length > 0 && (
                <div className="text-xs text-slate-600">
                  <p className="font-semibold text-slate-800 mb-1">Submitted Reports ({reports.length}):</p>
                  {reports.map((rep) => (
                    <p key={rep.id}>• {rep.title} ({rep.status})</p>
                  ))}
                </div>
              )}
            </section>
          );
        })}

        {(committees ?? []).length === 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
            No active sub-committees yet.
          </div>
        )}
      </div>
    </PortalShell>
  );
}

export default function AdminSubCommitteesPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <AdminSubCommitteesContent />
    </Suspense>
  );
}
