'use server';

import { revalidatePath } from 'next/cache';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { writeAuditLog } from '@/lib/auth/audit';

export async function updateSystemSettingAction(formData: FormData) {
  if (!isSupabaseConfigured()) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, role_type')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!profile || profile.role_type !== 'super_admin') return;

  const key = String(formData.get('key') ?? '').trim();
  const rawJson = String(formData.get('value_json') ?? '').trim();
  if (!key || !rawJson) return;

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return;
  }

  await supabase
    .from('system_settings')
    .update({ value: parsed, updated_by: profile.id })
    .eq('key', key);

  await writeAuditLog({
    actorUserId: user.id,
    actorProfileId: profile.id,
    action: 'update_system_setting',
    targetTable: 'system_settings',
    targetId: key,
    newData: parsed,
  });

  revalidatePath('/admin/settings');
}


import { createAdminClient } from '@/lib/supabase/admin';
import { storeAutomaticBackupSnapshot, type BackupSnapshot } from '@/lib/backup/snapshot';

export interface BackupActionState {
  success?: string;
  error?: string;
}

const RESTORE_ORDER = [
  'system_settings',
  'roles_and_offices',
  'programs',
  'program_subjects',
  'schools',
  'news_posts',
  'sub_committees',
] as const;

export async function triggerSnapshotBackupAction(
  _prev: BackupActionState
): Promise<BackupActionState> {
  if (!isSupabaseConfigured()) return { error: 'Not configured' };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Unauthorized' };

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, role_type')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!profile || profile.role_type !== 'super_admin') return { error: 'Forbidden' };

  try {
    const res = await storeAutomaticBackupSnapshot();
    await writeAuditLog({
      actorUserId: user.id,
      actorProfileId: profile.id,
      action: 'create_snapshot_backup',
      targetTable: 'system_backups',
      newData: res,
    });
    revalidatePath('/admin/settings');
    return { success: `Snapshot saved (${res.fileName}).` };
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Snapshot failed' };
  }
}

export async function restoreBackupAction(
  _prev: BackupActionState,
  formData: FormData
): Promise<BackupActionState> {
  if (!isSupabaseConfigured()) return { error: 'Not configured' };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Unauthorized' };

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, role_type')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!profile || profile.role_type !== 'super_admin') return { error: 'Forbidden' };

  const file = formData.get('backup_file') as File | null;
  const mode = String(formData.get('mode') ?? 'dry_run');
  if (!file || file.size === 0) return { error: 'Please choose a JSON backup file.' };

  let parsed: BackupSnapshot;
  try {
    const text = await file.text();
    parsed = JSON.parse(text) as BackupSnapshot;
    if (!parsed?.data || typeof parsed.data !== 'object') {
      return { error: 'Invalid backup format.' };
    }
  } catch {
    return { error: 'Could not parse JSON backup file.' };
  }

  const summary = Object.entries(parsed.data)
    .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.length : 0}`)
    .join(', ');

  if (mode === 'dry_run') {
    return {
      success: `Dry-run verified! Exported at ${parsed.exportedAt ?? 'unknown'}. Tables: ${summary}`,
    };
  }

  const admin = createAdminClient();
  if (!admin) return { error: 'Service role key missing for restore.' };

  let restoredCount = 0;
  for (const table of RESTORE_ORDER) {
    const rows = parsed.data[table];
    if (!Array.isArray(rows) || rows.length === 0) continue;
    const conflictCol = table === 'system_settings' ? 'key' : 'id';
    const { error } = await admin.from(table).upsert(rows, { onConflict: conflictCol });
    if (!error) restoredCount += rows.length;
  }

  await writeAuditLog({
    actorUserId: user.id,
    actorProfileId: profile.id,
    action: 'restore_backup_snapshot',
    targetTable: 'system_backups',
    newData: { restoredCount, exportedAt: parsed.exportedAt },
  });

  revalidatePath('/admin/settings');
  return {
    success: `Restore completed (${restoredCount} configuration/catalog records upserted safely without deleting existing data).`,
  };
}
