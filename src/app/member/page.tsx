import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { PortalShell } from '@/components/PortalShell';

async function MemberContent() {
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

  return (
    <PortalShell
      title="Member Portal"
      roleBadge={profile.membership_no ?? 'Member'}
      userName={profile.full_name}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Link
          href="/member/profile"
          className="rounded-2xl border border-emerald-200 bg-white p-6 hover:border-[var(--brand-green)] transition-colors"
        >
          <h2 className="text-base font-bold text-[var(--brand-green)]">Profile →</h2>
          <p className="mt-1 text-sm text-slate-600">
            View and edit your picture, email, password, gender, blood group, date of birth, and phone.
          </p>
        </Link>
        <Link
          href="/member/reports"
          className="rounded-2xl border border-emerald-200 bg-white p-6 hover:border-[var(--brand-green)] transition-colors"
        >
          <h2 className="text-base font-bold text-[var(--brand-green)]">Annual Reports →</h2>
          <p className="mt-1 text-sm text-slate-600">
            Read annual committee reports shared by the President.
          </p>
        </Link>
        <Link
          href="/member/accounts"
          className="rounded-2xl border border-emerald-200 bg-white p-6 hover:border-[var(--brand-green)] transition-colors"
        >
          <h2 className="text-base font-bold text-[var(--brand-green)]">My Accounts &amp; Balance →</h2>
          <p className="mt-1 text-sm text-slate-600">
            View committee totals and your personal dues, fines, receipts, and balance.
          </p>
        </Link>
        <Link
          href="/member/meetings"
          className="rounded-2xl border border-emerald-200 bg-white p-6 hover:border-[var(--brand-green)] transition-colors"
        >
          <h2 className="text-base font-bold text-[var(--brand-green)]">Meetings &amp; Online Rooms →</h2>
          <p className="mt-1 text-sm text-slate-600">
            View agendas, minutes, attendance, and join invited LiveKit meetings.
          </p>
        </Link>
        <Link
          href="/member/requests"
          className="rounded-2xl border border-emerald-200 bg-white p-6 hover:border-[var(--brand-green)] transition-colors"
        >
          <h2 className="text-base font-bold text-[var(--brand-green)]">Requests →</h2>
          <p className="mt-1 text-sm text-slate-600">
            Submit requests for committee approval and track status.
          </p>
        </Link>
        <Link
          href="/member/qa"
          className="rounded-2xl border border-emerald-200 bg-white p-6 hover:border-[var(--brand-green)] transition-colors"
        >
          <h2 className="text-base font-bold text-[var(--brand-green)]">Q&amp;A Board →</h2>
          <p className="mt-1 text-sm text-slate-600">
            Ask questions and participate in moderated committee discussions.
          </p>
        </Link>
        <Link
          href="/member/voting"
          className="rounded-2xl border border-emerald-200 bg-white p-6 hover:border-[var(--brand-green)] transition-colors"
        >
          <h2 className="text-base font-bold text-[var(--brand-green)]">Elections &amp; Amendments →</h2>
          <p className="mt-1 text-sm text-slate-600">
            Vote by secret ballot and propose Bye-Law amendments.
          </p>
        </Link>
        <Link
          href="/member/discipline"
          className="rounded-2xl border border-emerald-200 bg-white p-6 hover:border-[var(--brand-green)] transition-colors"
        >
          <h2 className="text-base font-bold text-[var(--brand-green)]">Discipline Record →</h2>
          <p className="mt-1 text-sm text-slate-600">
            View your record, submit appeals, or file a remorse statement.
          </p>
        </Link>
      </div>
    </PortalShell>
  );
}

export default function MemberDashboardPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <MemberContent />
    </Suspense>
  );
}
