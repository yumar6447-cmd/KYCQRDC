import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendInterviewEmails } from '@/lib/interviews/reminders';

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get('authorization');

  if (cronSecret && authHeader && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json({ error: 'Database not configured' }, { status: 503 });
  }

  const now = new Date();
  const in26Hours = new Date(now.getTime() + 26 * 60 * 60 * 1000).toISOString();
  const todayStr = now.toISOString().slice(0, 10);

  const { data: interviews } = await admin
    .from('member_interviews')
    .select('*, member_applications ( full_name, email, is_under_18, guardian_name, guardian_email )')
    .eq('status', 'scheduled')
    .gte('scheduled_at', now.toISOString())
    .lte('scheduled_at', in26Hours);

  let sent24h = 0;
  let sentDayOf = 0;

  for (const iv of interviews ?? []) {
    const app = iv.member_applications as {
      full_name: string;
      email: string;
      is_under_18: boolean;
      guardian_name?: string | null;
      guardian_email?: string | null;
    } | null;
    if (!app) continue;

    const hoursAway = (new Date(iv.scheduled_at).getTime() - now.getTime()) / (1000 * 60 * 60);
    const isSameDay = iv.scheduled_at.slice(0, 10) === todayStr;

    if (!iv.reminder_24h_sent_at && hoursAway <= 25 && hoursAway > 6) {
      await sendInterviewEmails({
        applicantName: app.full_name,
        applicantEmail: app.email,
        isUnder18: Boolean(app.is_under_18),
        guardianName: app.guardian_name,
        guardianEmail: app.guardian_email,
        scheduledAt: iv.scheduled_at,
        venueOrLink: iv.venue_or_link,
        isOnline: Boolean(iv.is_online),
        whatToBring: iv.what_to_bring,
        contactPerson: iv.contact_person,
        contactPhone: iv.contact_phone,
        applicantToken: iv.applicant_token,
        subjectPrefix: '24-Hour Reminder: KYCQRDC Membership Interview',
        introLine: 'This is a 24-hour reminder for your upcoming KYCQRDC membership interview:',
      });
      await admin
        .from('member_interviews')
        .update({ reminder_24h_sent_at: now.toISOString() })
        .eq('id', iv.id);
      sent24h++;
    }

    if (!iv.reminder_day_sent_at && isSameDay) {
      await sendInterviewEmails({
        applicantName: app.full_name,
        applicantEmail: app.email,
        isUnder18: Boolean(app.is_under_18),
        guardianName: app.guardian_name,
        guardianEmail: app.guardian_email,
        scheduledAt: iv.scheduled_at,
        venueOrLink: iv.venue_or_link,
        isOnline: Boolean(iv.is_online),
        whatToBring: iv.what_to_bring,
        contactPerson: iv.contact_person,
        contactPhone: iv.contact_phone,
        applicantToken: iv.applicant_token,
        subjectPrefix: 'Today: KYCQRDC Membership Interview Reminder',
        introLine: 'Reminder: Your KYCQRDC membership interview is scheduled for today:',
      });
      await admin
        .from('member_interviews')
        .update({ reminder_day_sent_at: now.toISOString() })
        .eq('id', iv.id);
      sentDayOf++;
    }
  }

  return NextResponse.json({ ok: true, sent24h, sentDayOf });
}
