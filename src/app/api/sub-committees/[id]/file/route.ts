import { NextRequest, NextResponse } from 'next/server';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { canAccessSubCommittee } from '@/lib/sub-committees/access';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Database not configured' }, { status: 503 });
  }

  const { id: subCommitteeId } = await context.params;
  const filePath = request.nextUrl.searchParams.get('path') ?? '';
  const fileName = request.nextUrl.searchParams.get('name') ?? 'attachment';

  if (!subCommitteeId || !filePath || !filePath.startsWith(`${subCommitteeId}/`)) {
    return NextResponse.json({ error: 'Invalid attachment path' }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, role_type')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!profile) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const allowed = await canAccessSubCommittee(supabase, subCommitteeId, profile.id, profile.role_type);
  if (!allowed) {
    return NextResponse.json({ error: 'Access denied. You are not assigned to this sub-committee.' }, { status: 403 });
  }

  const admin = createAdminClient() ?? supabase;
  const { data: fileBlob, error } = await admin.storage
    .from('sub-committee-files')
    .download(filePath);

  if (error || !fileBlob) {
    return NextResponse.json({ error: 'Attachment not found' }, { status: 404 });
  }

  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const buffer = await fileBlob.arrayBuffer();

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      'Content-Type': fileBlob.type || 'application/octet-stream',
      'Content-Disposition': `inline; filename="${safeName}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
