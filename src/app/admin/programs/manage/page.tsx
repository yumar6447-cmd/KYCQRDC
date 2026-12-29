import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { PortalShell } from '@/components/PortalShell';
import { ProgramsManagerClient, type ManagedProgramRow } from '@/components/ProgramsManagerClient';

async function ManageProgramsContent() {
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
  const [{ data: programs }, { data: schoolReqs }, { data: studentRows }] = await Promise.all([
    db
      .from('programs')
      .select(
        'id, title_en, program_type, description, start_date, end_date, registration_deadline, base_fee, student_registration_fee, max_students_per_school, is_published, is_archived, is_yearly'
      )
      .order('created_at', { ascending: false }),
    db.from('school_program_requests').select('program_id'),
    db.from('program_students').select('program_id'),
  ]);

  const schoolCountMap = new Map<string, number>();
  for (const r of schoolReqs ?? []) {
    schoolCountMap.set(r.program_id, (schoolCountMap.get(r.program_id) ?? 0) + 1);
  }
  const studentCountMap = new Map<string, number>();
  for (const s of studentRows ?? []) {
    studentCountMap.set(s.program_id, (studentCountMap.get(s.program_id) ?? 0) + 1);
  }

  const rows: ManagedProgramRow[] = (programs ?? []).map((p) => ({
    ...p,
    base_fee: Number(p.base_fee ?? 0),
    student_registration_fee: Number(p.student_registration_fee ?? 0),
    is_archived: Boolean(p.is_archived),
    is_published: Boolean(p.is_published),
    is_yearly: Boolean(p.is_yearly),
    registered_schools_count: schoolCountMap.get(p.id) ?? 0,
    registered_students_count: studentCountMap.get(p.id) ?? 0,
  }));

  return (
    <PortalShell
      title="Programs Manager (View, Edit, Archive & Restore)"
      roleBadge="Super Admin"
      userName={profile.full_name}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link href="/admin" className="text-xs font-semibold text-[var(--brand-green)] hover:underline">
          ← Back to Admin Dashboard
        </Link>
        <Link href="/admin/programs" className="text-xs font-semibold text-slate-600 hover:underline">
          Go to Schools, Subjects, Scores &amp; Certificates →
        </Link>
      </div>

      <ProgramsManagerClient programs={rows} />
    </PortalShell>
  );
}

export default function AdminManageProgramsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <ManageProgramsContent />
    </Suspense>
  );
}
