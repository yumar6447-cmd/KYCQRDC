import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { PortalShell } from '@/components/PortalShell';
import { ADMIN_PORTAL_MENU } from '@/lib/navigation/portal-menus';
import { createAdminClient } from '@/lib/supabase/admin';
import { BackupRestorePanel } from '@/components/BackupRestorePanel';
import { updateSystemSettingAction } from './actions';

async function AdminSettingsContent() {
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

  const admin = createAdminClient();
  const [{ data: settings }, { data: logs }, snapshotsRes] = await Promise.all([
    supabase.from('system_settings').select('*').order('category').order('key'),
    supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(25),
    admin ? admin.storage.from('backups').list('', { limit: 10, sortBy: { column: 'created_at', order: 'desc' } }) : Promise.resolve({ data: [] }),
  ]);
  const recentSnapshots = (snapshotsRes.data ?? []).map((f) => ({ name: f.name, created_at: f.created_at ?? undefined }));

  return (
    <PortalShell title="Settings, Backups & Audit Logs" roleBadge="Super Admin" userName={profile.full_name} menuItems={ADMIN_PORTAL_MENU}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link href="/admin" className="text-xs font-semibold text-[var(--brand-green)] hover:underline">
          ← Back to Admin Dashboard
        </Link>
        <a
          href="/api/admin/backup"
          className="rounded-lg bg-[var(--brand-navy)] px-3 py-1.5 text-xs font-semibold text-white"
        >
          Download Full JSON Backup
        </a>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <BackupRestorePanel recentSnapshots={recentSnapshots} />
        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Configurable Rules &amp; Amounts</h2>
          <p className="text-xs text-slate-500">Edit any fee, fine, or rule without changing code.</p>
          <div className="space-y-3">
            {(settings ?? []).map((s) => (
              <form key={s.key} action={updateSystemSettingAction} className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5">
                <input type="hidden" name="key" value={s.key} />
                <div className="flex justify-between text-xs">
                  <span className="font-mono font-bold text-slate-900">{s.key}</span>
                  <span className="uppercase text-slate-500">{s.category}</span>
                </div>
                {s.description && <p className="text-[11px] text-slate-500">{s.description}</p>}
                <div className="flex gap-2">
                  <input
                    name="value_json"
                    defaultValue={JSON.stringify(s.value)}
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs"
                  />
                  <button type="submit" className="rounded-lg bg-[var(--brand-green)] px-3 py-1 text-xs font-semibold text-white">
                    Save
                  </button>
                </div>
              </form>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">Immutable Audit Logs (Latest 25)</h2>
          <div className="mt-3 space-y-2 text-xs">
            {(logs ?? []).map((l) => (
              <div key={l.id} className="border-b border-slate-100 pb-2">
                <p className="font-semibold text-slate-900">
                  {l.action} <span className="font-normal text-slate-500">on {l.target_table}</span>
                </p>
                <p className="text-[11px] text-slate-500">
                  {new Date(l.created_at).toLocaleString()} {l.reason ? `· Reason: ${l.reason}` : ''}
                </p>
              </div>
            ))}
            {(logs ?? []).length === 0 && <p className="text-slate-500">No audit entries yet.</p>}
          </div>
        </section>
      </div>
    </PortalShell>
  );
}

export default function AdminSettingsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <AdminSettingsContent />
    </Suspense>
  );
}
