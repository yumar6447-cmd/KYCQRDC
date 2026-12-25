import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { PortalShell } from '@/components/PortalShell';
import { respondDisciplineCaseAction } from './actions';

async function MemberDisciplineContent() {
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

  const { data: cases } = await supabase
    .from('discipline_cases')
    .select('*')
    .eq('profile_id', profile.id)
    .order('created_at', { ascending: false });

  return (
    <PortalShell title="My Discipline Record" roleBadge={profile.membership_no ?? 'Member'} userName={profile.full_name}>
      <div className="mb-4">
        <Link href="/member" className="text-xs font-semibold text-[var(--brand-green)] hover:underline">
          ← Back to Member Portal
        </Link>
      </div>

      <div className="space-y-4">
        {(cases ?? []).map((c) => (
          <div key={c.id} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3 text-xs">
            <div className="flex justify-between font-bold text-slate-900">
              <span>{c.offence_type}</span>
              <span className="capitalize">{c.status} {c.action_taken ? `· ${c.action_taken.replace('_', ' ')}` : ''}</span>
            </div>
            <p className="text-slate-700">{c.description}</p>
            <form action={respondDisciplineCaseAction} className="space-y-2 border-t border-slate-100 pt-3">
              <input type="hidden" name="case_id" value={c.id} />
              <textarea
                name="member_response"
                required
                defaultValue={c.member_response ?? ''}
                placeholder="Your response or appeal..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
              <input
                name="remorse_statement"
                defaultValue={c.remorse_statement ?? ''}
                placeholder="Remorse statement (for reinstatement)"
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
              <button type="submit" className="rounded-xl bg-[var(--brand-green)] px-4 py-1.5 font-semibold text-white">
                Submit Response / Appeal
              </button>
            </form>
          </div>
        ))}
        {(cases ?? []).length === 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
            You have no discipline records.
          </div>
        )}
      </div>
    </PortalShell>
  );
}

export default function MemberDisciplinePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <MemberDisciplineContent />
    </Suspense>
  );
}
