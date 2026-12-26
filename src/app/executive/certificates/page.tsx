import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { PortalShell } from '@/components/PortalShell';
import { saveCertificateAction } from '@/app/admin/programs/actions';

async function ExecutiveCertificatesContent() {
  if (!isSupabaseConfigured()) redirect('/login');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, full_name, role_type')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!profile) redirect('/login');
  if (!['executive', 'super_admin'].includes(profile.role_type)) {
    redirect('/member');
  }

  if (profile.role_type !== 'super_admin') {
    const { count } = await supabase
      .from('office_tenures')
      .select('*', { count: 'exact', head: true })
      .eq('profile_id', profile.id)
      .eq('is_active', true);
    if (!count || count === 0) {
      redirect('/member');
    }
  }

  const [{ data: programs }, { data: students }] = await Promise.all([
    supabase.from('programs').select('id, title_en').order('created_at', { ascending: false }),
    supabase.from('program_students').select('id, student_name, subject_name').order('created_at', { ascending: false }).limit(100),
  ]);

  return (
    <PortalShell title="Student Certificates" roleBadge="Executive" userName={profile.full_name}>
      <div className="mb-4">
        <Link href="/executive" className="text-xs font-semibold text-[var(--brand-green)] hover:underline">
          ← Back to Executive Portal
        </Link>
      </div>

      <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="text-base font-bold text-slate-900">Issue Student Certificate (Online JPG / Physical)</h2>
        <p className="mt-1 text-xs text-slate-500">
          Upload a JPG certificate for online presentation or mark physical certificate collection.
        </p>
        <form action={saveCertificateAction} className="mt-4 space-y-3">
          <select name="program_id" required className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
            <option value="">Select Program...</option>
            {(programs ?? []).map((p) => (
              <option key={p.id} value={p.id}>{p.title_en}</option>
            ))}
          </select>
          <select name="student_id" required className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
            <option value="">Select Student...</option>
            {(students ?? []).map((st) => (
              <option key={st.id} value={st.id}>{st.student_name} ({st.subject_name})</option>
            ))}
          </select>
          <select name="certificate_delivery" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
            <option value="online">Online Presentation (Upload JPG)</option>
            <option value="physical">Physical Presentation</option>
          </select>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Certificate Image (JPG)</label>
            <input name="certificate_file" type="file" accept="image/jpeg,image/jpg" className="block w-full text-xs" />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input type="checkbox" name="physical_collected" /> Physical Certificate Collected
          </label>
          <button type="submit" className="rounded-xl bg-[var(--brand-green)] px-4 py-2 text-xs font-semibold text-white">
            Save Certificate
          </button>
        </form>
      </div>
    </PortalShell>
  );
}

export default function ExecutiveCertificatesPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <ExecutiveCertificatesContent />
    </Suspense>
  );
}
