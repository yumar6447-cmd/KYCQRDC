import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { PortalShell } from '@/components/PortalShell';
import { ADMIN_PORTAL_MENU } from '@/lib/navigation/portal-menus';
import { AdminSchoolsClient, type AdminSchoolRow } from '@/components/AdminSchoolsClient';

async function AdminSchoolsContent() {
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
  const { data: schools } = await db
    .from('schools')
    .select('*')
    .order('created_at', { ascending: false });

  const rows: AdminSchoolRow[] = (schools ?? []).map((s) => ({
    ...s,
    payment_amount: Number(s.payment_amount ?? 0),
    payment_verified: Boolean(s.payment_verified),
    agreement_accepted: Boolean(s.agreement_accepted),
    teachers_count: Number(s.teachers_count ?? 0),
    student_count_estimate: Number(s.student_count_estimate ?? 0),
  }));

  return (
    <PortalShell
      title="School Registrations"
      roleBadge="Super Admin"
      userName={profile.full_name}
      menuItems={ADMIN_PORTAL_MENU}
    >
      <AdminSchoolsClient schools={rows} />
    </PortalShell>
  );
}

export default function AdminSchoolsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <AdminSchoolsContent />
    </Suspense>
  );
}
