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
  const [{ data: schools }, { data: reqs }, { data: stus }, { data: pays }] = await Promise.all([
    db.from('schools').select('*').order('created_at', { ascending: false }),
    db.from('school_program_requests').select('school_id'),
    db.from('program_students').select('school_id'),
    db.from('payments').select('school_id').not('school_id', 'is', null),
  ]);

  const attachedSet = new Set<string>();
  for (const r of [...(reqs ?? []), ...(stus ?? []), ...(pays ?? [])]) {
    if (r.school_id) attachedSet.add(r.school_id);
  }

  const rows: AdminSchoolRow[] = (schools ?? []).map((s) => ({
    ...s,
    payment_amount: Number(s.payment_amount ?? 0),
    payment_verified: Boolean(s.payment_verified),
    agreement_accepted: Boolean(s.agreement_accepted),
    teachers_count: Number(s.teachers_count ?? 0),
    student_count_estimate: Number(s.student_count_estimate ?? 0),
    is_archived: Boolean(s.is_archived),
    has_attached_records: attachedSet.has(s.id),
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
