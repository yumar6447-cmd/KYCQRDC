import { NextRequest, NextResponse } from 'next/server';
import { AccessToken } from 'livekit-server-sdk';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  const meetingId = request.nextUrl.searchParams.get('meetingId');
  if (!meetingId) {
    return NextResponse.json({ error: 'meetingId is required' }, { status: 400 });
  }

  const apiKey = process.env.LIVEKIT_API_KEY?.trim();
  const apiSecret = process.env.LIVEKIT_API_SECRET?.trim();
  const wsUrl = process.env.NEXT_PUBLIC_LIVEKIT_URL?.trim();

  if (!apiKey || !apiSecret || !wsUrl) {
    return NextResponse.json({ error: 'LiveKit is not configured yet.' }, { status: 503 });
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Database not configured' }, { status: 503 });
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
    .select('id, full_name, role_type')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!profile) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  // Invited members only (or Super Admin / P.R.O.)
  const { data: invitation } = await supabase
    .from('meeting_invitations')
    .select('id')
    .eq('meeting_id', meetingId)
    .eq('profile_id', profile.id)
    .maybeSingle();

  if (!invitation && profile.role_type !== 'super_admin') {
    return NextResponse.json({ error: 'Only invited members may join this meeting.' }, { status: 403 });
  }

  const { data: meeting } = await supabase
    .from('meetings')
    .select('livekit_room_name')
    .eq('id', meetingId)
    .maybeSingle();

  const roomName = meeting?.livekit_room_name ?? `kycqrdc-meeting-${meetingId}`;

  const at = new AccessToken(apiKey, apiSecret, {
    identity: profile.id,
    name: profile.full_name,
  });
  at.addGrant({
    roomJoin: true,
    room: roomName,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
  });

  return NextResponse.json({
    token: await at.toJwt(),
    wsUrl,
    roomName,
  });
}
