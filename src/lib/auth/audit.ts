import { createAdminClient } from '@/lib/supabase/admin';

export interface AuditLogInput {
  actorUserId?: string | null;
  actorProfileId?: string | null;
  action: string;
  targetTable: string;
  targetId?: string | null;
  oldData?: Record<string, unknown> | null;
  newData?: Record<string, unknown> | null;
  reason?: string | null;
  ipAddress?: string | null;
}

export async function writeAuditLog(input: AuditLogInput) {
  const admin = createAdminClient();
  if (!admin) return;

  await admin.from('audit_logs').insert({
    actor_user_id: input.actorUserId ?? null,
    actor_profile_id: input.actorProfileId ?? null,
    action: input.action,
    target_table: input.targetTable,
    target_id: input.targetId ?? null,
    old_data: input.oldData ?? null,
    new_data: input.newData ?? null,
    reason: input.reason ?? null,
    ip_address: input.ipAddress ?? null,
  });
}
