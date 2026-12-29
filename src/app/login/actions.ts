'use server';

import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { checkLoginRateLimit, recordLoginAttempt } from '@/lib/auth/rate-limit';
import { writeAuditLog } from '@/lib/auth/audit';

export type PortalRole = 'member' | 'executive' | 'school' | 'super_admin';

export interface LoginState {
  error?: string;
  requiresMfa?: boolean;
  factorId?: string;
  redirectTo?: string;
}

function getDashboardForRole(role: string): string {
  switch (role) {
    case 'super_admin':
      return '/admin';
    case 'executive':
      return '/executive';
    case 'school':
      return '/school';
    default:
      return '/member';
  }
}

export async function signInAction(
  _prevState: LoginState,
  formData: FormData
): Promise<LoginState> {
  const rawIdentifier = String(formData.get('email') ?? '').trim();
  const password = String(formData.get('password') ?? '');
  const selectedRole = String(formData.get('role') ?? 'member') as PortalRole;

  if (!rawIdentifier || !password) {
    return { error: 'Email / ID and password are required.' };
  }

  let email = rawIdentifier.toLowerCase();
  const adminClientForLookup = createAdminClient();
  if (selectedRole === 'school' && !rawIdentifier.includes('@')) {
    if (adminClientForLookup) {
      const { data: sch } = await adminClientForLookup
        .from('schools')
        .select('email, status')
        .ilike('school_code', rawIdentifier)
        .maybeSingle();
      if (!sch) {
        return { error: 'School ID not found. Please check your School ID or email.' };
      }
      if (sch.status !== 'approved') {
        return { error: `Your school registration is currently ${sch.status}. Only approved schools can sign in.` };
      }
      email = sch.email.toLowerCase();
    }
  } else if ((selectedRole === 'member' || selectedRole === 'executive') && !rawIdentifier.includes('@')) {
    if (adminClientForLookup) {
      const { data: prof } = await adminClientForLookup
        .from('profiles')
        .select('email')
        .ilike('membership_no', rawIdentifier)
        .maybeSingle();
      if (!prof?.email) {
        return { error: 'Member ID not found. Please check your Member ID or email.' };
      }
      email = prof.email.toLowerCase();
    }
  }

  const hdrs = await headers();
  const ip = hdrs.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';

  const rate = await checkLoginRateLimit(email, ip);
  if (!rate.allowed) {
    return {
      error: `Too many failed login attempts. Please wait ${rate.retryAfterMinutes} minutes before trying again.`,
    };
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  if (!supabaseUrl || supabaseUrl.includes('YOUR-PROJECT-REF')) {
    return {
      error:
        'Supabase Project URL is not configured in .env.local yet. Please set NEXT_PUBLIC_SUPABASE_URL and restart the server.',
    };
  }

  let data: Awaited<ReturnType<Awaited<ReturnType<typeof createClient>>['auth']['signInWithPassword']>>['data'];
  let error: Awaited<ReturnType<Awaited<ReturnType<typeof createClient>>['auth']['signInWithPassword']>>['error'];

  const supabase = await createClient();
  try {
    const res = await supabase.auth.signInWithPassword({ email, password });
    data = res.data;
    error = res.error;
  } catch {
    return { error: 'Could not reach Supabase. Please check NEXT_PUBLIC_SUPABASE_URL in .env.local.' };
  }

  if (error || !data.user) {
    await recordLoginAttempt(email, false, ip);
    return { error: 'Invalid email or password.' };
  }

  const admin = createAdminClient();
  let profile: { id: string; role_type: string; status: string } | null = null;
  let profileErr: { message: string } | null = null;

  if (admin) {
    const res = await admin
      .from('profiles')
      .select('id, role_type, status')
      .eq('user_id', data.user.id)
      .maybeSingle();
    profile = res.data;
    profileErr = res.error;
  }

  // Fallback to authenticated user session if admin client is missing or misconfigured
  if (!profile) {
    const res = await supabase
      .from('profiles')
      .select('id, role_type, status')
      .eq('user_id', data.user.id)
      .maybeSingle();
    if (res.data) {
      profile = res.data;
      profileErr = null;
    } else if (!profileErr) {
      profileErr = res.error;
    }
  }

  if (profileErr) {
    await supabase.auth.signOut();
    return { error: `Could not verify profile: ${profileErr.message}` };
  }

  if (!profile) {
    await supabase.auth.signOut();
    return { error: `No committee profile found for ${email}.` };
  }

  if (profile.status !== 'active') {
    await supabase.auth.signOut();
    return { error: `Your account is currently ${profile.status}. Please contact the committee.` };
  }

  if (selectedRole === 'super_admin' && profile.role_type !== 'super_admin') {
    await supabase.auth.signOut();
    return { error: 'This account does not have Super Admin access.' };
  }

  if (selectedRole === 'executive') {
    if (profile.role_type !== 'super_admin') {
      const tenureClient = admin ?? supabase;
      const { count } = await tenureClient
        .from('office_tenures')
        .select('*', { count: 'exact', head: true })
        .eq('profile_id', profile.id)
        .eq('is_active', true);

      if (!count || count === 0) {
        await supabase.auth.signOut();
        return { error: 'You must be appointed or selected as an Executive before signing in here.' };
      }

      if (profile.role_type !== 'executive' && admin) {
        await admin.from('profiles').update({ role_type: 'executive' }).eq('id', profile.id);
      }
    }
  }

  if (selectedRole === 'school') {
    if (!['school', 'super_admin'].includes(profile.role_type)) {
      await supabase.auth.signOut();
      return { error: 'This account is not registered as a School.' };
    }
    if (profile.role_type === 'school' && admin) {
      const { data: schRow } = await admin
        .from('schools')
        .select('status')
        .eq('user_id', data.user.id)
        .maybeSingle();
      if (!schRow || schRow.status !== 'approved') {
        await supabase.auth.signOut();
        return { error: 'Only approved schools can log in. Your registration is still pending or rejected.' };
      }
    }
  }

  if (selectedRole === 'member') {
    if (profile.role_type === 'school') {
      await supabase.auth.signOut();
      return { error: 'School accounts must sign in using the School tab.' };
    }
    if (profile.role_type === 'executive') {
      await supabase.auth.signOut();
      return { error: 'You are an Executive officer. Please sign in using the Executive tab.' };
    }
  }

  await recordLoginAttempt(email, true, ip);
  await writeAuditLog({
    actorUserId: data.user.id,
    actorProfileId: profile.id,
    action: 'login',
    targetTable: 'profiles',
    targetId: profile.id,
    ipAddress: ip,
  });

  if (selectedRole === 'super_admin' && profile.role_type === 'super_admin') {
    const { data: factors } = await supabase.auth.mfa.listFactors();
    const totp = factors?.totp?.find((f) => f.status === 'verified');
    if (!totp) {
      redirect('/admin/security?setup=required');
    }

    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal?.currentLevel !== 'aal2') {
      return {
        requiresMfa: true,
        factorId: totp.id,
        redirectTo: '/admin',
      };
    }
  }

  redirect(getDashboardForRole(selectedRole));
}

export async function verifyMfaAction(
  _prevState: LoginState,
  formData: FormData
): Promise<LoginState> {
  const factorId = String(formData.get('factorId') ?? '');
  const code = String(formData.get('code') ?? '').trim();

  if (!factorId || !code) {
    return { requiresMfa: true, factorId, error: 'Please enter the 6-digit verification code.' };
  }

  const supabase = await createClient();
  const { data: challenge, error: challengeErr } = await supabase.auth.mfa.challenge({ factorId });
  if (challengeErr || !challenge) {
    return { requiresMfa: true, factorId, error: 'Failed to start verification challenge.' };
  }

  const { error: verifyErr } = await supabase.auth.mfa.verify({
    factorId,
    challengeId: challenge.id,
    code,
  });

  if (verifyErr) {
    return { requiresMfa: true, factorId, error: 'Invalid verification code. Try again.' };
  }

  redirect('/admin');
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect('/login');
}
