import { NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Not configured' }, { status: 503 });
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

  let allowed = profile.role_type === 'super_admin';
  if (!allowed && profile.role_type === 'executive') {
    const { data: tenures } = await supabase
      .from('office_tenures')
      .select('roles_and_offices ( slug )')
      .eq('profile_id', profile.id)
      .eq('is_active', true);
    allowed = (tenures ?? []).some((t) => {
      const slug = (t.roles_and_offices as { slug?: string } | null)?.slug;
      return slug === 'financial_secretary' || slug === 'treasurer' || slug === 'auditor';
    });
  }

  if (!allowed) {
    return NextResponse.json({ error: 'Forbidden: Finance or Super Admin access required.' }, { status: 403 });
  }

  const [{ data: payments }, { data: expenses }] = await Promise.all([
    supabase
      .from('payments')
      .select('receipt_no, amount, method, reference, status, created_at')
      .order('created_at', { ascending: false }),
    supabase
      .from('expenses')
      .select('title, purpose, amount, status, created_at')
      .order('created_at', { ascending: false }),
  ]);

  const wb = XLSX.utils.book_new();
  const paySheet = XLSX.utils.json_to_sheet(payments ?? []);
  const expSheet = XLSX.utils.json_to_sheet(expenses ?? []);
  XLSX.utils.book_append_sheet(wb, paySheet, 'Payments');
  XLSX.utils.book_append_sheet(wb, expSheet, 'Expenses');

  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

  return new NextResponse(buf, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="kycqrdc-financial-report.xlsx"',
    },
  });
}
