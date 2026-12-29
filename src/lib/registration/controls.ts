import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  DEFAULT_MEMBER_AGREEMENT,
  DEFAULT_SCHOOL_AGREEMENT,
  type AgreementConfig,
} from '@/lib/auth/agreement';

export interface RegistrationControls {
  member_open: boolean;
  member_limit: number | null;
  school_open: boolean;
  school_limit: number | null;
}

export interface RegistrationAvailability {
  allowed: boolean;
  reason?: string;
  currentCount: number;
  limit: number | null;
}

export async function getRegistrationControls(): Promise<RegistrationControls> {
  const defaults: RegistrationControls = {
    member_open: true,
    member_limit: null,
    school_open: true,
    school_limit: null,
  };
  if (!isSupabaseConfigured()) return defaults;

  const supabase = await createClient();
  const db = createAdminClient() ?? supabase;
  const { data } = await db
    .from('system_settings')
    .select('value')
    .eq('key', 'registration_controls')
    .maybeSingle();

  const val = (data?.value ?? {}) as Partial<RegistrationControls>;
  return {
    member_open: val.member_open ?? true,
    member_limit: val.member_limit ?? null,
    school_open: val.school_open ?? true,
    school_limit: val.school_limit ?? null,
  };
}

export async function checkMemberRegistrationAvailability(): Promise<RegistrationAvailability> {
  const controls = await getRegistrationControls();
  if (!controls.member_open) {
    return {
      allowed: false,
      reason: 'New Member Registration is currently closed by Super Admin.',
      currentCount: 0,
      limit: controls.member_limit,
    };
  }
  if (!isSupabaseConfigured() || controls.member_limit === null) {
    return { allowed: true, currentCount: 0, limit: controls.member_limit };
  }

  const supabase = await createClient();
  const db = createAdminClient() ?? supabase;
  const [{ count: pendingCount }, { count: activeCount }] = await Promise.all([
    db.from('member_applications').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
    db.from('profiles').select('id', { count: 'exact', head: true }).in('role_type', ['member', 'executive']),
  ]);
  const total = (pendingCount ?? 0) + (activeCount ?? 0);
  if (total >= controls.member_limit) {
    return {
      allowed: false,
      reason: `Member registration limit (${controls.member_limit}) has been reached.`,
      currentCount: total,
      limit: controls.member_limit,
    };
  }
  return { allowed: true, currentCount: total, limit: controls.member_limit };
}

export async function checkSchoolRegistrationAvailability(): Promise<RegistrationAvailability> {
  const controls = await getRegistrationControls();
  if (!controls.school_open) {
    return {
      allowed: false,
      reason: 'School Registration is currently closed by Super Admin.',
      currentCount: 0,
      limit: controls.school_limit,
    };
  }
  if (!isSupabaseConfigured() || controls.school_limit === null) {
    return { allowed: true, currentCount: 0, limit: controls.school_limit };
  }

  const supabase = await createClient();
  const db = createAdminClient() ?? supabase;
  const { count } = await db
    .from('schools')
    .select('id', { count: 'exact', head: true })
    .in('status', ['pending', 'approved']);
  const total = count ?? 0;
  if (total >= controls.school_limit) {
    return {
      allowed: false,
      reason: `School registration limit (${controls.school_limit}) has been reached.`,
      currentCount: total,
      limit: controls.school_limit,
    };
  }
  return { allowed: true, currentCount: total, limit: controls.school_limit };
}

export async function getAgreementConfig(kind: 'member' | 'school'): Promise<AgreementConfig> {
  const fallback = kind === 'member' ? DEFAULT_MEMBER_AGREEMENT : DEFAULT_SCHOOL_AGREEMENT;
  if (!isSupabaseConfigured()) return fallback;

  const supabase = await createClient();
  const db = createAdminClient() ?? supabase;
  const key = kind === 'member' ? 'member_agreement' : 'school_agreement';
  const { data } = await db.from('system_settings').select('value').eq('key', key).maybeSingle();
  const val = (data?.value ?? {}) as Partial<AgreementConfig>;
  if (!val.body) return fallback;
  return {
    version: val.version || fallback.version,
    title: val.title || fallback.title,
    body: val.body,
  };
}
