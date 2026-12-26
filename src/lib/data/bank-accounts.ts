import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';

export interface BankAccountInfo {
  id: string;
  bank_name: string;
  account_name: string;
  account_number: string;
  is_active?: boolean;
}

export const DEFAULT_BANK_ACCOUNT: BankAccountInfo = {
  id: 'default-moniepoint',
  bank_name: 'Moniepoint',
  account_name: 'Kadaure youth committee for Qur’anic Recitation and Development Concept',
  account_number: '9121638807',
  is_active: true,
};

export async function getCommitteeBankAccounts(): Promise<BankAccountInfo[]> {
  if (!isSupabaseConfigured()) return [DEFAULT_BANK_ACCOUNT];
  const supabase = await createClient();
  const { data } = await supabase
    .from('system_settings')
    .select('value')
    .eq('key', 'committee_bank_accounts')
    .maybeSingle();

  const raw = data?.value;
  if (Array.isArray(raw) && raw.length > 0) {
    return raw as BankAccountInfo[];
  }
  return [DEFAULT_BANK_ACCOUNT];
}
