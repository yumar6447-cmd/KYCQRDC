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
