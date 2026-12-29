import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { PortalShell } from '@/components/PortalShell';
import { ADMIN_PORTAL_MENU } from '@/lib/navigation/portal-menus';
import { AdminElectionsClient, type AdminElectionRow } from '@/components/AdminElectionsClient';
import {
  scheduleMeetingAction,
  recordAttendanceAction,
  decideDisciplineCaseAction,
  moderateQaAction,
  decideMemberRequestAction,
  createElectionAction,
} from './actions';

async function AdminGovernanceContent() {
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

  const [{ data: meetings }, { data: members }, { data: cases }, { data: qa }, { data: requests }, { data: elections }, { data: ballots }] =
    await Promise.all([
      supabase.from('meetings').select('id, title, scheduled_at').order('scheduled_at', { ascending: false }).limit(10),
      supabase.from('profiles').select('id, full_name').eq('status', 'active').order('full_name'),
      supabase.from('discipline_cases').select('*, profiles!discipline_cases_profile_id_fkey ( full_name )').in('status', ['flagged', 'open', 'appealed']),
      supabase.from('qa_threads').select('*').eq('status', 'pending'),
      supabase.from('member_requests').select('*, profiles!member_requests_profile_id_fkey ( full_name )').eq('status', 'submitted'),
      supabase.from('elections').select('*').order('created_at', { ascending: false }),
      supabase.from('secret_ballots').select('election_id'),
    ]);

  const voteCountMap = new Map<string, number>();
  for (const b of ballots ?? []) {
    voteCountMap.set(b.election_id, (voteCountMap.get(b.election_id) ?? 0) + 1);
  }
  const electionRows: AdminElectionRow[] = (elections ?? []).map((el) => ({
    id: el.id,
    title: el.title,
    election_type: el.election_type,
    ends_at: el.ends_at,
    is_active: Boolean(el.is_active),
    is_published: el.is_published === undefined ? true : Boolean(el.is_published),
    is_archived: Boolean(el.is_archived),
    votes_count: voteCountMap.get(el.id) ?? 0,
  }));

  return (
    <PortalShell
      title="Meetings, Discipline, Q&A & Voting"
      roleBadge="Governance"
      userName={profile.full_name}
      menuItems={ADMIN_PORTAL_MENU}
    >
      <div className="mb-4">
        <Link href="/admin" className="text-xs font-semibold text-[var(--brand-green)] hover:underline">
          ← Back to Admin Dashboard
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Schedule Meeting */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">Schedule Meeting &amp; Send Agenda</h2>
          <form action={scheduleMeetingAction} className="mt-3 space-y-2.5">
            <input name="title" required placeholder="Meeting Title" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            <div className="grid grid-cols-3 gap-2">
              <select name="meeting_type" className="rounded-xl border border-slate-300 px-2 py-2 text-sm">
                <option value="regular">Regular (Last Fri)</option>
                <option value="agm">AGM (Aug Last Fri)</option>
                <option value="emergency">Emergency</option>
                <option value="online">Online</option>
              </select>
              <select name="mode" className="rounded-xl border border-slate-300 px-2 py-2 text-sm">
                <option value="physical">Physical</option>
                <option value="online">Online (LiveKit)</option>
                <option value="hybrid">Hybrid</option>
              </select>
              <input name="scheduled_at" type="datetime-local" required className="rounded-xl border border-slate-300 px-2 py-2 text-sm" />
            </div>
            <textarea name="agenda" required rows={2} placeholder="Agenda (sent ≥24h ahead)..." className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input type="checkbox" name="send_agenda_email" defaultChecked /> Email agenda to invited members
            </label>
            <button type="submit" className="rounded-xl bg-[var(--brand-green)] px-4 py-2 text-xs font-semibold text-white">
              Schedule Meeting
            </button>
          </form>
        </section>

        {/* Record Attendance */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">Record Attendance &amp; Propose Fines</h2>
          <form action={recordAttendanceAction} className="mt-3 space-y-2.5">
            <select name="meeting_id" required className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
              <option value="">Select Meeting...</option>
              {(meetings ?? []).map((m) => (
                <option key={m.id} value={m.id}>{m.title}</option>
              ))}
            </select>
            <select name="profile_id" required className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
              <option value="">Select Member...</option>
              {(members ?? []).map((m) => (
                <option key={m.id} value={m.id}>{m.full_name}</option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <select name="status" className="rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="present">Present</option>
                <option value="late">Late (₦100 fine)</option>
                <option value="absent_unexcused">Absent Unexcused (₦300 / ₦1,000 AGM)</option>
                <option value="excused">Excused (Waived)</option>
              </select>
              <input name="excuse_reason" placeholder="Excuse reason (if any)" className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <button type="submit" className="rounded-xl bg-[var(--brand-navy)] px-4 py-2 text-xs font-semibold text-white">
              Save Attendance
            </button>
          </form>
        </section>

        {/* Discipline Cases */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">Discipline Cases &amp; Flags</h2>
          <div className="mt-3 space-y-3 text-xs">
            {(cases ?? []).map((c) => {
              const mem = c.profiles as { full_name?: string } | null;
              return (
                <div key={c.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                  <p className="font-bold text-slate-900">{mem?.full_name} — {c.offence_type}</p>
                  <p className="text-slate-600">{c.description}</p>
                  <form action={decideDisciplineCaseAction} className="flex gap-2">
                    <input type="hidden" name="case_id" value={c.id} />
                    <select name="action_taken" className="rounded border border-slate-300 bg-white px-2 py-1">
                      <option value="warning_1">Warning 1</option>
                      <option value="warning_2">Warning 2</option>
                      <option value="fine">Confirm Fine</option>
                      <option value="suspension">Suspension</option>
                      <option value="removal">Removal</option>
                      <option value="waived">Waive</option>
                      <option value="reinstated">Reinstate</option>
                    </select>
                    <button type="submit" className="rounded bg-[var(--brand-green)] px-3 py-1 font-semibold text-white">
                      Apply Decision
                    </button>
                  </form>
                </div>
              );
            })}
            {(cases ?? []).length === 0 && <p className="text-slate-500">No open discipline cases.</p>}
          </div>
        </section>

        {/* Create Secret-Ballot Vote & Moderate Q&A / Requests */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">Create Secret-Ballot Election / Amendment</h2>
            <form action={createElectionAction} className="mt-3 space-y-2">
              <input name="title" required placeholder="Election / Vote Title" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <div className="grid grid-cols-2 gap-2">
                <select name="election_type" className="rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  <option value="office_election">Office Election</option>
                  <option value="bye_law_amendment">Bye-Law Amendment</option>
                </select>
                <input name="ends_at" type="datetime-local" required className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <input name="options" required placeholder="Comma-separated options (e.g. Candidate A, Candidate B)" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              <button type="submit" className="rounded-xl bg-[var(--brand-green)] px-4 py-2 text-xs font-semibold text-white">
                Open Vote
              </button>
            </form>
          </div>

          <div className="border-t border-slate-100 pt-3 space-y-2 text-xs">
            <h3 className="font-bold text-slate-900">Pending Q&amp;A ({(qa ?? []).length}) &amp; Requests ({(requests ?? []).length})</h3>
            {(qa ?? []).map((q) => (
              <div key={q.id} className="flex items-center justify-between gap-2">
                <span className="truncate">{q.question}</span>
                <form action={moderateQaAction} className="flex gap-1">
                  <input type="hidden" name="thread_id" value={q.id} />
                  <button name="status" value="approved" type="submit" className="rounded bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-800">Approve</button>
                  <button name="status" value="hidden" type="submit" className="rounded bg-red-50 px-2 py-0.5 font-semibold text-red-700">Hide</button>
                </form>
              </div>
            ))}
            {(requests ?? []).map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-2">
                <span className="truncate">{r.subject}</span>
                <form action={decideMemberRequestAction} className="flex gap-1">
                  <input type="hidden" name="request_id" value={r.id} />
                  <button name="status" value="approved" type="submit" className="rounded bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-800">Approve</button>
                  <button name="status" value="rejected" type="submit" className="rounded bg-red-50 px-2 py-0.5 font-semibold text-red-700">Reject</button>
                </form>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-2 space-y-4">
          <h2 className="text-base font-bold text-slate-900">
            Manage Elections &amp; Amendments (Close, Unpublish, Archive &amp; Restore)
          </h2>
          <AdminElectionsClient elections={electionRows} />
        </section>
      </div>
    </PortalShell>
  );
}

export default function AdminGovernancePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <AdminGovernanceContent />
    </Suspense>
  );
}
