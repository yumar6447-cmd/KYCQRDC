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
