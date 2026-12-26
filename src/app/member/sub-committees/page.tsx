import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { PortalShell } from '@/components/PortalShell';
import { submitSubCommitteeReportAction } from './actions';

async function MemberSubCommitteesContent() {
  if (!isSupabaseConfigured()) redirect('/login');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, full_name, membership_no')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!profile) redirect('/login');

  const { data: committees } = await supabase
    .from('sub_committees')
    .select(`
      *,
      leader:profiles!sub_committees_leader_id_fkey ( full_name ),
      sub_committee_members ( id, profiles ( full_name ) ),
      sub_committee_reports ( id, title, status, created_at )
    `)
    .eq('is_active', true);

  return (
    <PortalShell
      title="Sub-Committees & Reports"
      roleBadge={profile.membership_no ?? 'Member'}
      userName={profile.full_name}
    >
      <div className="mb-4">
        <Link href="/member" className="text-xs font-semibold text-[var(--brand-green)] hover:underline">
          ← Back to Member Portal
        </Link>
      </div>

      <div className="space-y-6">
        {(committees ?? []).map((sc) => {
          const leader = sc.leader as { full_name?: string } | null;
          const members = (sc.sub_committee_members ?? []) as { id: string; profiles: { full_name?: string } | null }[];
          const reports = (sc.sub_committee_reports ?? []) as { id: string; title: string; status: string }[];

          return (
            <section key={sc.id} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">{sc.name}</h2>
                  {sc.description && <p className="text-xs text-slate-600">{sc.description}</p>}
                </div>
                <span className="text-xs font-semibold text-[var(--brand-green)]">
                  Leader: {leader?.full_name ?? 'Unassigned'}
                </span>
              </div>

              <div className="text-xs text-slate-600">
                <span className="font-semibold">Members: </span>
                {members.length > 0
                  ? members.map((m) => m.profiles?.full_name).filter(Boolean).join(', ')
                  : 'None assigned'}
              </div>

              <form action={submitSubCommitteeReportAction} className="space-y-2 border-t border-slate-100 pt-4">
                <input type="hidden" name="sub_committee_id" value={sc.id} />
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
                <div className="space-y-1 text-xs text-slate-600">
                  {reports.map((rep) => (
                    <p key={rep.id}>
                      • {rep.title} ({rep.status})
                    </p>
                  ))}
                </div>
              )}
            </section>
          );
        })}
        {(committees ?? []).length === 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
            No sub-committees created yet.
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
