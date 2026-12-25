import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { PortalShell } from '@/components/PortalShell';
import { submitMemberRequestAction } from './actions';

async function MemberRequestsContent() {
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

  const { data: requests } = await supabase
    .from('member_requests')
    .select('*')
    .eq('profile_id', profile.id)
    .order('created_at', { ascending: false });

  return (
    <PortalShell title="My Requests" roleBadge={profile.membership_no ?? 'Member'} userName={profile.full_name}>
      <div className="mb-4">
        <Link href="/member" className="text-xs font-semibold text-[var(--brand-green)] hover:underline">
          ← Back to Member Portal
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">Submit Request for Approval</h2>
          <form action={submitMemberRequestAction} className="mt-4 space-y-3">
            <input name="subject" required placeholder="Request Subject" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            <textarea name="details" required rows={4} placeholder="Describe your request..." className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            <button type="submit" className="rounded-xl bg-[var(--brand-green)] px-4 py-2 text-xs font-semibold text-white">
              Submit Request
            </button>
          </form>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">Request Status History</h2>
          <div className="mt-4 space-y-3 text-xs">
            {(requests ?? []).map((r) => (
              <div key={r.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex justify-between font-bold text-slate-900">
                  <span>{r.subject}</span>
                  <span className="capitalize text-[var(--brand-green)]">{r.status.replace('_', ' ')}</span>
                </div>
                <p className="mt-1 text-slate-600">{r.details}</p>
                {r.reviewer_notes && <p className="mt-1 text-slate-500">Note: {r.reviewer_notes}</p>}
              </div>
            ))}
            {(requests ?? []).length === 0 && <p className="text-slate-500">No requests submitted yet.</p>}
          </div>
        </section>
      </div>
    </PortalShell>
  );
}

export default function MemberRequestsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <MemberRequestsContent />
    </Suspense>
  );
}
