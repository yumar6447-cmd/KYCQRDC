import { createAdminClient } from '@/lib/supabase/admin';

const MAX_FAILED_ATTEMPTS = 5;
const WINDOW_MINUTES = 15;

export async function checkLoginRateLimit(identifier: string): Promise<{
  allowed: boolean;
  remaining: number;
  retryAfterMinutes?: number;
}> {
  const admin = createAdminClient();
  if (!admin) {
    return { allowed: true, remaining: MAX_FAILED_ATTEMPTS };
  }

  const cutoff = new Date(Date.now() - WINDOW_MINUTES * 60 * 1000).toISOString();
  const { count, error } = await admin
    .from('login_attempts')
    .select('*', { count: 'exact', head: true })
    .eq('identifier', identifier.toLowerCase())
    .eq('succeeded', false)
    .gte('attempted_at', cutoff);

  if (error || count === null) {
    return { allowed: true, remaining: MAX_FAILED_ATTEMPTS };
  }

  if (count >= MAX_FAILED_ATTEMPTS) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterMinutes: WINDOW_MINUTES,
    };
  }

  return {
    allowed: true,
    remaining: MAX_FAILED_ATTEMPTS - count,
  };
}

export async function recordLoginAttempt(
  identifier: string,
  succeeded: boolean,
  ipAddress?: string
) {
  const admin = createAdminClient();
  if (!admin) return;

  await admin.from('login_attempts').insert({
    identifier: identifier.toLowerCase(),
    succeeded,
    ip_address: ipAddress ?? null,
  });
}
