import { NextRequest, NextResponse } from 'next/server';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { canAccessSubCommittee } from '@/lib/sub-committees/access';
import { uploadToBucket } from '@/lib/supabase/storage';

async function getAuthContext(subCommitteeId: string) {
  if (!isSupabaseConfigured()) {
    return { error: NextResponse.json({ error: 'Database not configured' }, { status: 503 }) };
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, full_name, role_type')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!profile) {
    return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) };
  }

  const allowed = await canAccessSubCommittee(supabase, subCommitteeId, profile.id, profile.role_type);
  if (!allowed) {
    return {
      error: NextResponse.json(
        { error: 'Access removed or denied. You are not assigned to this sub-committee.' },
        { status: 403 }
      ),
    };
  }

  return { supabase, profile };
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id: subCommitteeId } = await context.params;
  const auth = await getAuthContext(subCommitteeId);
  if ('error' in auth) return auth.error;

  const db = createAdminClient() ?? auth.supabase;
  const { data: messages, error } = await db
    .from('sub_committee_messages')
    .select(`
      id,
      sub_committee_id,
      sender_id,
      body,
      attachment_path,
      attachment_name,
      attachment_type,
      is_deleted,
      created_at,
      sender:profiles!sub_committee_messages_sender_id_fkey ( full_name, role_type )
    `)
    .eq('sub_committee_id', subCommitteeId)
    .order('created_at', { ascending: true })
    .limit(200);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ messages: messages ?? [] });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id: subCommitteeId } = await context.params;
  const auth = await getAuthContext(subCommitteeId);
  if ('error' in auth) return auth.error;

  const formData = await request.formData();
  const body = String(formData.get('body') ?? '').trim();
  const file = formData.get('file') as File | null;

  if (!body && (!file || file.size === 0)) {
    return NextResponse.json({ error: 'Message text or attachment is required.' }, { status: 400 });
  }

  let attachmentPath: string | null = null;
  let attachmentName: string | null = null;
  let attachmentType: string | null = null;

  if (file && file.size > 0) {
    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json({ error: 'Attachment must be 10 MB or smaller.' }, { status: 400 });
    }
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `${subCommitteeId}/${Date.now()}-${safeName}`;
    const uploaded = await uploadToBucket({
      bucket: 'sub-committee-files',
      path: storagePath,
      file,
      fallbackClient: auth.supabase,
      isPublic: false,
    });
    if (uploaded.error) {
      return NextResponse.json({ error: uploaded.error }, { status: 500 });
    }
    attachmentPath = uploaded.path ?? storagePath;
    attachmentName = file.name;
    attachmentType = file.type || 'application/octet-stream';
  }

  const db = createAdminClient() ?? auth.supabase;
  const { data: inserted, error } = await db
    .from('sub_committee_messages')
    .insert({
      sub_committee_id: subCommitteeId,
      sender_id: auth.profile.id,
      body,
      attachment_path: attachmentPath,
      attachment_name: attachmentName,
      attachment_type: attachmentType,
    })
    .select(`
      id,
      sub_committee_id,
      sender_id,
      body,
      attachment_path,
      attachment_name,
      attachment_type,
      is_deleted,
      created_at,
      sender:profiles!sub_committee_messages_sender_id_fkey ( full_name, role_type )
    `)
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ message: inserted }, { status: 201 });
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id: subCommitteeId } = await context.params;
  const auth = await getAuthContext(subCommitteeId);
  if ('error' in auth) return auth.error;

  if (auth.profile.role_type !== 'super_admin') {
    return NextResponse.json({ error: 'Only Super Admin can moderate messages.' }, { status: 403 });
  }

  const messageId = request.nextUrl.searchParams.get('messageId');
  if (!messageId) {
    return NextResponse.json({ error: 'messageId is required' }, { status: 400 });
  }

  const db = createAdminClient() ?? auth.supabase;
  const { error } = await db
    .from('sub_committee_messages')
    .update({
      is_deleted: true,
      deleted_by: auth.profile.id,
      body: '[Message removed by Super Admin]',
      attachment_path: null,
      attachment_name: null,
      attachment_type: null,
    })
    .eq('id', messageId)
    .eq('sub_committee_id', subCommitteeId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
