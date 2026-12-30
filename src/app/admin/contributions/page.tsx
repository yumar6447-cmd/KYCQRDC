import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { PortalShell } from '@/components/PortalShell';
import { ADMIN_PORTAL_MENU } from '@/lib/navigation/portal-menus';
import {
  AdminContributionsClient,
  type ContributionRow,
} from '@/components/AdminContributionsClient';

async function AdminContributionsContent() {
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

  const db = createAdminClient() ?? supabase;
  const [{ data: contributors }, { data: unpaidDues }, { data: paymentRows }] = await Promise.all([
    db
      .from('profiles')
      .select('id, full_name, membership_no, role_type')
      .eq('status', 'active')
      .in('role_type', ['member', 'executive'])
      .order('full_name'),
    db
      .from('invoices_and_charges')
      .select('id, member_profile_id, description, amount')
      .in('status', ['unpaid', 'partial'])
      .not('member_profile_id', 'is', null)
      .order('created_at', { ascending: false })
      .limit(200),
    db
      .from('payments')
      .select('*')
      .in('payer_type', ['external', 'internal'])
      .order('created_at', { ascending: false })
      .limit(200),
  ]);

  const nameMap = new Map((contributors ?? []).map((c) => [c.id, c.full_name]));

  const rows: ContributionRow[] = (paymentRows ?? []).map((p) => {
    let contributorName = 'Private Non-Member Donor';
    if (p.payer_type === 'external' && p.member_profile_id) {
      contributorName = nameMap.get(p.member_profile_id) ?? 'Member';
    } else if (p.payer_type === 'internal') {
      contributorName = p.donor_consent && p.donor_name ? p.donor_name : 'Private Non-Member Donor';
    }
    return {
      id: p.id,
      payer_type: p.payer_type,
      contributor_name: contributorName,
      amount: Number(p.amount ?? 0),
      method: p.method,
      reference: p.reference,
      receipt_no: p.receipt_no,
      receipt_url: p.receipt_url ?? null,
      contribution_purpose: p.contribution_purpose ?? null,
      contribution_purpose_other: p.contribution_purpose_other ?? null,
      contribution_mode: p.contribution_mode ?? null,
      description: p.description ?? null,
      payment_date: p.payment_date ?? null,
      created_at: p.created_at,
      status: p.status,
      reversal_reason: p.reversal_reason ?? null,
      donor_consent: Boolean(p.donor_consent),
    };
  });

  return (
    <PortalShell
      title="External & Internal Contributions"
      roleBadge="Super Admin"
      userName={profile.full_name}
      menuItems={ADMIN_PORTAL_MENU}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link href="/admin" className="text-xs font-semibold text-[var(--brand-green)] hover:underline">
          ← Back to Admin Dashboard
        </Link>
        <Link href="/admin/accounts" className="text-xs font-semibold text-slate-600 hover:underline">
          Go to Accounts, Fees &amp; Audit →
        </Link>
      </div>

      <AdminContributionsClient
        contributors={contributors ?? []}
        unpaidDues={(unpaidDues ?? []).map((d) => ({
          id: d.id,
          member_profile_id: String(d.member_profile_id),
          description: d.description,
          amount: Number(d.amount ?? 0),
        }))}
        contributions={rows}
      />
    </PortalShell>
  );
}

export default function AdminContributionsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <AdminContributionsContent />
    </Suspense>
  );
}
