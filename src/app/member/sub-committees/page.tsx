import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { PortalShell } from '@/components/PortalShell';
import { SubCommitteeChat } from '@/components/SubCommitteeChat';
import { getAccessibleSubCommittees } from '@/lib/sub-committees/access';
import {
  submitSubCommitteeReportAction,
  addSubCommitteeMemberAction,
  updateSubCommitteeInfoAction,
  removeSubCommitteeMemberAction,
} from './actions';

async function MemberSubCommitteesContent() {
  if (!isSupabaseConfigured()) redirect('/login');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, full_name, membership_no, role_type')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!profile) redirect('/login');

  const backHref =
    profile.role_type === 'super_admin'
      ? '/admin'
      : profile.role_type === 'executive'
      ? '/executive'
      : '/member';
  const backLabel =
    profile.role_type === 'super_admin'
      ? '← Back to Admin Dashboard'
      : profile.role_type === 'executive'
      ? '← Back to Executive Portal'
      : '← Back to Member Portal';

  const db = createAdminClient() ?? supabase;
  const [committees, { data: activeMembers }] = await Promise.all([
    getAccessibleSubCommittees(supabase, profile.id, profile.role_type),
    db
      .from('profiles')
      .select('id, full_name, membership_no')
      .eq('status', 'active')
      .order('full_name'),
  ]);

  return (
    <PortalShell
      title="Sub-Committees, Reports & Chat"
      roleBadge={profile.membership_no ?? profile.role_type}
      userName={profile.full_name}
    >
      <div className="mb-4">
        <Link href={backHref} className="text-xs font-semibold text-[var(--brand-green)] hover:underline">
          {backLabel}
        </Link>
      </div>

      <div className="space-y-6">
        {committees.map((sc) => {
          const leader = sc.leader as { id?: string; full_name?: string } | null;
          const members = (sc.sub_committee_members ?? []) as {
            id: string;
            profile_id: string;
            profiles: { full_name?: string; membership_no?: string | null } | null;
          }[];
          const reports = (sc.sub_committee_reports ?? []) as {
            id: string;
            title: string;
            content: string;
            status: string;
            created_at: string;
          }[];
          const isLeader = sc.leader_id === profile.id || profile.role_type === 'super_admin';

          return (
            <section key={sc.id} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">{sc.name}</h2>
                  {sc.description && <p className="text-xs text-slate-600">{sc.description}</p>}
                </div>
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-[var(--brand-green)]">
                  Leader: {leader?.full_name ?? 'Unassigned'}
                </span>
              </div>

              <div className="text-xs text-slate-600">
                <span className="font-semibold">Assigned Members ({members.length}): </span>
                {members.length > 0
                  ? members.map((m) => m.profiles?.full_name).filter(Boolean).join(', ')
                  : 'None assigned'}
              </div>

              {isLeader && (
                <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
                  <form action={updateSubCommitteeInfoAction} className="space-y-2">
                    <input type="hidden" name="sub_committee_id" value={sc.id} />
                    <p className="text-xs font-semibold text-[var(--brand-green)]">
                      Leader / Admin Action — Edit Sub-Committee:
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        name="name"
                        required
                        defaultValue={sc.name}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                      />
                      <input
                        name="description"
                        defaultValue={sc.description ?? ''}
                        placeholder="Description"
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <button
                      type="submit"
                      className="rounded-lg bg-slate-800 px-3 py-1 text-xs font-semibold text-white"
                    >
                      Save Sub-Committee Details
                    </button>
                  </form>

                  <form
                    action={addSubCommitteeMemberAction}
                    className="flex flex-wrap items-center gap-2 border-t border-emerald-200 pt-2"
                  >
                    <input type="hidden" name="sub_committee_id" value={sc.id} />
                    <select
                      name="member_profile_id"
                      required
                      className="flex-1 min-w-[180px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option value="">Select Member to Add...</option>
                      {(activeMembers ?? []).map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.full_name} {m.membership_no ? `(${m.membership_no})` : ''}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      className="rounded-lg bg-[var(--brand-green)] px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Add Member
                    </button>
                  </form>

                  {members.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 border-t border-emerald-200 pt-2">
                      {members.map((m) => (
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
                            title="Remove member"
                          >
                            ×
                          </button>
                        </form>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Real-Time Chat */}
              <SubCommitteeChat
                subCommitteeId={sc.id}
                subCommitteeName={sc.name}
                currentProfileId={profile.id}
                isSuperAdmin={profile.role_type === 'super_admin'}
              />

              {/* Reports */}
              <form action={submitSubCommitteeReportAction} className="space-y-2 border-t border-slate-100 pt-4">
                <input type="hidden" name="sub_committee_id" value={sc.id} />
                <p className="text-xs font-bold text-slate-800">Sub-Committee Reports</p>
                <input
                  name="title"
                  required
                  placeholder="Sub-committee report title"
                  className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
                />
                <textarea
                  name="content"
                  required
                  rows={2}
                  placeholder="Report summary..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-[var(--brand-green)] px-4 py-1.5 text-xs font-semibold text-white"
                >
                  Submit Sub-Committee Report
                </button>
              </form>

              {reports.length > 0 && (
                <div className="space-y-2 text-xs text-slate-600 border-t border-slate-100 pt-3">
                  {reports.map((rep) => (
                    <div key={rep.id} className="rounded-lg bg-slate-50 p-2.5 border border-slate-200">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">{rep.title}</span>
                        <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-600 border border-slate-200">
                          {rep.status}
                        </span>
                      </div>
                      <p className="mt-1 whitespace-pre-line">{rep.content}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })}

        {committees.length === 0 && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
            You are not currently assigned to any active sub-committee. Only assigned members, leaders, and Super Admin can view sub-committee menus, reports, and chats.
          </div>
        )}
      </div>
    </PortalShell>
  );
}

export default function MemberSubCommitteesPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <MemberSubCommitteesContent />
    </Suspense>
  );
}
