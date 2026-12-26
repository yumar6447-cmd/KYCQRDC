import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { PortalShell } from '@/components/PortalShell';
import { ProfileEditor } from '@/components/ProfileEditor';

async function ExecutiveProfileContent() {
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

  const { data: tenures } = await supabase
    .from('office_tenures')
    .select('roles_and_offices ( name_en )')
    .eq('profile_id', profile.id)
    .eq('is_active', true);

  const officeNames = (tenures ?? [])
    .map((t) => (t.roles_and_offices as { name_en?: string } | null)?.name_en)
    .filter(Boolean)
    .join(', ');

  return (
    <PortalShell
      title="Executive Profile"
      roleBadge={officeNames || 'Executive'}
      userName={profile.full_name}
    >
      <div className="mb-4">
        <Link href="/executive" className="text-xs font-semibold text-[var(--brand-green)] hover:underline">
          ← Back to Executive Portal
        </Link>
      </div>
      <ProfileEditor profile={{ ...profile, office_label: officeNames || 'Executive' }} />
    </PortalShell>
  );
}

export default function ExecutiveProfilePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <ExecutiveProfileContent />
    </Suspense>
  );
}
