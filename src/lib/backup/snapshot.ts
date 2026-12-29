import { createAdminClient } from '@/lib/supabase/admin';

export const BACKUP_TABLES = [
  'profiles',
  'member_applications',
  'roles_and_offices',
  'office_tenures',
  'system_settings',
  'schools',
  'programs',
  'program_subjects',
  'school_program_requests',
  'program_students',
  'competition_scores',
  'musabaqa_criteria',
  'musabaqa_judge_assignments',
  'musabaqa_score_entries',
  'musabaqa_score_audit',
  'invoices_and_charges',
  'payments',
  'expenses',
  'meetings',
  'meeting_attendance',
  'discipline_cases',
  'elections',
  'election_options',
  'news_posts',
  'sub_committees',
  'sub_committee_members',
  'sub_committee_reports',
  'audit_logs',
] as const;

export type BackupTableName = (typeof BACKUP_TABLES)[number];

export interface BackupSnapshot {
  version: string;
  exportedAt: string;
  data: Record<string, Record<string, unknown>[]>;
}

export async function generateFullBackupSnapshot(): Promise<BackupSnapshot> {
  const admin = createAdminClient();
  if (!admin) {
    throw new Error('Admin client not configured');
  }

  const results = await Promise.all(
    BACKUP_TABLES.map(async (table) => {
      const { data } = await admin.from(table).select('*');
      return [table, (data ?? []) as Record<string, unknown>[]] as const;
    })
  );

  return {
    version: '2.0',
    exportedAt: new Date().toISOString(),
    data: Object.fromEntries(results),
  };
}

export async function storeAutomaticBackupSnapshot(): Promise<{
  fileName: string;
  tableCounts: Record<string, number>;
}> {
  const admin = createAdminClient();
  if (!admin) {
    throw new Error('Admin client not configured');
  }

  const snapshot = await generateFullBackupSnapshot();
  const { data: buckets } = await admin.storage.listBuckets();
  if (!(buckets ?? []).some((b) => b.name === 'backups')) {
    await admin.storage.createBucket('backups', { public: false });
  }

  const fileName = `auto-backup-${snapshot.exportedAt.replace(/[:.]/g, '-')}.json`;
  const payload = JSON.stringify(snapshot);

  const { error } = await admin.storage
    .from('backups')
    .upload(fileName, new Blob([payload], { type: 'application/json' }), {
      contentType: 'application/json',
      upsert: true,
    });

  if (error) {
    throw new Error(error.message);
  }

  const tableCounts: Record<string, number> = {};
  for (const [k, v] of Object.entries(snapshot.data)) {
    tableCounts[k] = v.length;
  }

  return { fileName, tableCounts };
}
