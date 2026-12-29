import { createAdminClient } from '@/lib/supabase/admin';

const MAX_FAILED_ATTEMPTS = 5;
const WINDOW_MINUTES = 15;

export async function checkLoginRateLimit(
  identifier: string,
  ipAddress?: string
): Promise<{
  allowed: boolean;
  remaining: number;
  retryAfterMinutes?: number;
}> {
  const admin = createAdminClient();
  if (!admin) {
    return { allowed: true, remaining: MAX_FAILED_ATTEMPTS };
  }

  const cutoff = new Date(Date.now() - WINDOW_MINUTES * 60 * 1000).toISOString();
  const [{ count: idCount, error: idErr }, { count: ipCount }] = await Promise.all([
    admin
      .from('login_attempts')
      .select('*', { count: 'exact', head: true })
      .eq('identifier', identifier.toLowerCase())
      .eq('succeeded', false)
      .gte('attempted_at', cutoff),
    ipAddress && ipAddress !== 'unknown'
      ? admin
          .from('login_attempts')
          .select('*', { count: 'exact', head: true })
          .eq('ip_address', ipAddress)
          .eq('succeeded', false)
          .gte('attempted_at', cutoff)
      : Promise.resolve({ count: 0 }),
  ]);

  if (idErr || idCount === null) {
    return { allowed: true, remaining: MAX_FAILED_ATTEMPTS };
  }

  if (idCount >= MAX_FAILED_ATTEMPTS || (ipCount ?? 0) >= MAX_FAILED_ATTEMPTS * 3) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterMinutes: WINDOW_MINUTES,
    };
  }

  return {
    allowed: true,
    remaining: MAX_FAILED_ATTEMPTS - idCount,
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
