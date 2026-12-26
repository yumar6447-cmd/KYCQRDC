import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { PortalShell } from '@/components/PortalShell';
import { ProfileEditor } from '@/components/ProfileEditor';

async function MemberProfileContent() {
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
      title="Member Profile"
      roleBadge={profile.membership_no ?? 'Member'}
      userName={profile.full_name}
    >
      <div className="mb-4">
        <Link href="/member" className="text-xs font-semibold text-[var(--brand-green)] hover:underline">
          ← Back to Member Portal
        </Link>
      </div>
      <ProfileEditor profile={profile} />
    </PortalShell>
  );
}

export default function MemberProfilePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <MemberProfileContent />
    </Suspense>
  );
}
