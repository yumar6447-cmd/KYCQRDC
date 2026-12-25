import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { PortalShell } from '@/components/PortalShell';

async function IdCardContent() {
  if (!isSupabaseConfigured()) redirect('/login');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!profile) redirect('/login');

  return (
    <PortalShell
      title="Digital ID Card"
      roleBadge={profile.membership_no ?? 'Member'}
      userName={profile.full_name}
    >
      <div className="mb-4">
        <Link href="/member" className="text-xs font-semibold text-[var(--brand-green)] hover:underline">
          ← Back to Member Portal
        </Link>
      </div>

      <div className="mx-auto max-w-sm rounded-3xl border-2 border-[var(--brand-green)] bg-white p-6 shadow-md">
        <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
          <Image src="/logo.png" alt="KYCQRDC" width={48} height={48} className="h-12 w-12" />
          <div>
            <p className="text-xs font-extrabold text-[var(--brand-green)]">KYCQRDC</p>
            <p className="text-[11px] text-slate-500">Kadaure New Millennium City, Kaduna</p>
          </div>
        </div>

        <div className="mt-5 flex flex-col items-center text-center">
          {profile.photo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={profile.photo_url}
              alt={profile.full_name}
              className="h-24 w-24 rounded-2xl border border-slate-200 object-cover"
            />
          ) : (
            <div className="flex h-24 w-24 items-center justify-center rounded-2xl bg-emerald-50 text-2xl font-bold text-[var(--brand-green)]">
              {profile.full_name.slice(0, 2).toUpperCase()}
            </div>
          )}

          <h2 className="mt-3 text-lg font-bold text-slate-900">{profile.full_name}</h2>
          <p className="mt-1 font-mono text-sm font-bold text-[var(--brand-navy)]">
            {profile.membership_no ?? 'PENDING-ID'}
          </p>
          <span className="mt-2 rounded-full bg-emerald-50 px-3 py-0.5 text-xs font-semibold uppercase text-[var(--brand-green)]">
            {profile.status}
          </span>
        </div>

        <div className="mt-5 border-t border-slate-100 pt-3 text-xs text-slate-500 space-y-1">
          <p>Phone: {profile.phone ?? '—'}</p>
          <p>Email: {profile.email}</p>
        </div>
      </div>
    </PortalShell>
  );
}

export default function MemberIdCardPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <IdCardContent />
    </Suspense>
  );
}
