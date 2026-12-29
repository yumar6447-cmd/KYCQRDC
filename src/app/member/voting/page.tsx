import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { PortalShell } from '@/components/PortalShell';
import { castSecretBallotAction, proposeAmendmentAction } from './actions';

async function MemberVotingContent() {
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

  const [{ data: elections }, { data: receipts }, { data: amendments }] = await Promise.all([
    supabase.from('elections').select('*, election_options ( id, label )').eq('is_active', true),
    supabase.from('voter_receipts').select('election_id').eq('voter_profile_id', profile.id),
    supabase.from('bye_law_amendments').select('*').order('created_at', { ascending: false }),
  ]);

  const votedIds = new Set((receipts ?? []).map((r) => r.election_id));

  return (
    <PortalShell title="Elections & Bye-Law Amendments" roleBadge={profile.membership_no ?? 'Member'} userName={profile.full_name}>
      <div className="mb-4">
        <Link href="/member" className="text-xs font-semibold text-[var(--brand-green)] hover:underline">
          ← Back to Member Portal
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-4">
          <h2 className="text-base font-bold text-slate-900">Active Secret-Ballot Votes</h2>
          {(elections ?? [])
            .filter((el) => el.is_published !== false && !el.is_archived)
            .map((el) => {
            const hasVoted = votedIds.has(el.id);
            const options = (el.election_options ?? []) as { id: string; label: string }[];
            return (
              <div key={el.id} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                <h3 className="font-bold text-slate-900">{el.title}</h3>
                {el.description && <p className="text-xs text-slate-600">{el.description}</p>}
                {hasVoted ? (
                  <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-[var(--brand-green)]">
                    You have already cast your secret ballot for this vote.
                  </p>
                ) : (
                  <form action={castSecretBallotAction} className="space-y-2">
                    <input type="hidden" name="election_id" value={el.id} />
                    {options.map((opt) => (
                      <label key={opt.id} className="flex items-center gap-2 text-sm text-slate-800">
                        <input type="radio" name="option_id" value={opt.id} required />
                        <span>{opt.label}</span>
                      </label>
                    ))}
                    <button type="submit" className="rounded-xl bg-[var(--brand-green)] px-4 py-2 text-xs font-semibold text-white">
                      Cast Secret Ballot
                    </button>
                  </form>
                )}
              </div>
            );
          })}
          {(elections ?? []).length === 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 text-xs text-slate-500">
              No active elections or amendment votes at this time.
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Propose Bye-Law Amendment</h2>
          <form action={proposeAmendmentAction} className="space-y-3">
            <input name="title" required placeholder="Amendment Title" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            <textarea name="proposed_text" required rows={3} placeholder="Proposed change to Bye-Law..." className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            <button type="submit" className="rounded-xl bg-[var(--brand-navy)] px-4 py-2 text-xs font-semibold text-white">
              Submit Proposal
            </button>
          </form>
          <div className="border-t border-slate-100 pt-3 space-y-2 text-xs">
            {(amendments ?? []).map((a) => (
              <div key={a.id} className="flex justify-between">
                <span className="font-medium text-slate-800">{a.title}</span>
                <span className="capitalize text-slate-500">{a.status}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </PortalShell>
  );
}

export default function MemberVotingPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <MemberVotingContent />
    </Suspense>
  );
}
