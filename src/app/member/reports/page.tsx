import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { PortalShell } from '@/components/PortalShell';

async function MemberReportsContent() {
  if (!isSupabaseConfigured()) redirect('/login');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, membership_no')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!profile) redirect('/login');

  const { data: reports } = await supabase
    .from('executive_reports')
    .select('*, roles_and_offices ( name_en )')
    .eq('shared_with_members', true)
    .in('status', ['submitted', 'reviewed'])
    .order('created_at', { ascending: false });

  return (
    <PortalShell
      title="Annual Reports"
      roleBadge={profile.membership_no ?? 'Member'}
      userName={profile.full_name}
    >
      <div className="mb-4">
        <Link href="/member" className="text-xs font-semibold text-[var(--brand-green)] hover:underline">
          ← Back to Member Portal
        </Link>
      </div>
      <div className="space-y-4">
        {(reports ?? []).map((r) => (
          <article key={r.id} className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-lg font-bold text-slate-900">{r.title}</h2>
            <p className="text-xs text-slate-500 mt-0.5">Period: {r.period} · Status: {r.status}</p>
            <p className="mt-3 whitespace-pre-line text-sm text-slate-700">{r.content}</p>
          </article>
        ))}
        {(reports ?? []).length === 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
            No annual reports shared yet.
          </div>
        )}
      </div>
    </PortalShell>
  );
}

export default function MemberReportsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <MemberReportsContent />
    </Suspense>
  );
}
