import { NextResponse } from 'next/server';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';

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
    .select('role_type')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!profile || profile.role_type !== 'super_admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const [
    profiles,
    offices,
    tenures,
    settings,
    schools,
    programs,
    invoices,
    payments,
    expenses,
    meetings,
    auditLogs,
  ] = await Promise.all([
    supabase.from('profiles').select('*'),
    supabase.from('roles_and_offices').select('*'),
    supabase.from('office_tenures').select('*'),
    supabase.from('system_settings').select('*'),
    supabase.from('schools').select('*'),
    supabase.from('programs').select('*'),
    supabase.from('invoices_and_charges').select('*'),
    supabase.from('payments').select('*'),
    supabase.from('expenses').select('*'),
    supabase.from('meetings').select('*'),
    supabase.from('audit_logs').select('*'),
  ]);

  const backup = {
    exportedAt: new Date().toISOString(),
    data: {
      profiles: profiles.data ?? [],
      roles_and_offices: offices.data ?? [],
      office_tenures: tenures.data ?? [],
      system_settings: settings.data ?? [],
      schools: schools.data ?? [],
      programs: programs.data ?? [],
      invoices_and_charges: invoices.data ?? [],
      payments: payments.data ?? [],
      expenses: expenses.data ?? [],
      meetings: meetings.data ?? [],
      audit_logs: auditLogs.data ?? [],
    },
  };

  return new NextResponse(JSON.stringify(backup, null, 2), {
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': `attachment; filename="kycqrdc-backup-${new Date().toISOString().slice(0, 10)}.json"`,
    },
  });
}
