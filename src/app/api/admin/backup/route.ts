import { NextResponse } from 'next/server';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { generateFullBackupSnapshot } from '@/lib/backup/snapshot';
import { writeAuditLog } from '@/lib/auth/audit';

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Not configured' }, { status: 503 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, role_type')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!profile || profile.role_type !== 'super_admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const backup = await generateFullBackupSnapshot();

  await writeAuditLog({
    actorUserId: user.id,
    actorProfileId: profile.id,
    action: 'download_full_backup',
    targetTable: 'system_backups',
  });

  return new NextResponse(JSON.stringify(backup, null, 2), {
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': `attachment; filename="kycqrdc-backup-${new Date().toISOString().slice(0, 10)}.json"`,
    },
  });
}
