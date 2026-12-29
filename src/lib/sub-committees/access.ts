import { createAdminClient } from '@/lib/supabase/admin';
import type { SupabaseClient } from '@supabase/supabase-js';

export async function hasAnySubCommittee(
  supabase: SupabaseClient,
  profileId: string,
  roleType: string
): Promise<boolean> {
  const db = createAdminClient() ?? supabase;

  if (roleType === 'super_admin') {
    const { count } = await db
      .from('sub_committees')
      .select('id', { count: 'exact', head: true })
      .eq('is_active', true);
    return (count ?? 0) > 0;
  }

  const [{ count: leaderCount }, { data: memberRows }] = await Promise.all([
    db
      .from('sub_committees')
      .select('id', { count: 'exact', head: true })
      .eq('is_active', true)
      .eq('leader_id', profileId),
    db
      .from('sub_committee_members')
      .select('sub_committee_id, sub_committees!inner ( id, is_active )')
      .eq('profile_id', profileId)
      .eq('sub_committees.is_active', true)
      .limit(1),
  ]);

  return (leaderCount ?? 0) > 0 || (memberRows ?? []).length > 0;
}

export async function canAccessSubCommittee(
  supabase: SupabaseClient,
  subCommitteeId: string,
  profileId: string,
  roleType: string
): Promise<boolean> {
  const db = createAdminClient() ?? supabase;

  const { data: sc } = await db
    .from('sub_committees')
    .select('id, leader_id, is_active')
    .eq('id', subCommitteeId)
    .maybeSingle();

  if (!sc || !sc.is_active) return false;
  if (roleType === 'super_admin') return true;
  if (sc.leader_id === profileId) return true;

  const { data: membership } = await db
    .from('sub_committee_members')
    .select('id')
    .eq('sub_committee_id', subCommitteeId)
    .eq('profile_id', profileId)
    .maybeSingle();

  return Boolean(membership);
}

export async function getAccessibleSubCommittees(
  supabase: SupabaseClient,
  profileId: string,
  roleType: string
) {
  const db = createAdminClient() ?? supabase;

  if (roleType === 'super_admin') {
    const { data } = await db
      .from('sub_committees')
      .select(`
        *,
        leader:profiles!sub_committees_leader_id_fkey ( id, full_name ),
        sub_committee_members ( id, profile_id, profiles ( full_name, membership_no ) ),
        sub_committee_reports ( id, title, content, status, created_at )
      `)
      .eq('is_active', true)
      .order('created_at', { ascending: false });
    return data ?? [];
  }

  const [{ data: ledRows }, { data: memberRows }] = await Promise.all([
    db.from('sub_committees').select('id').eq('is_active', true).eq('leader_id', profileId),
    db.from('sub_committee_members').select('sub_committee_id').eq('profile_id', profileId),
  ]);

  const ids = Array.from(
    new Set([
      ...(ledRows ?? []).map((r) => r.id),
      ...(memberRows ?? []).map((r) => r.sub_committee_id),
    ])
  );

  if (ids.length === 0) return [];

  const { data } = await db
    .from('sub_committees')
    .select(`
      *,
      leader:profiles!sub_committees_leader_id_fkey ( id, full_name ),
      sub_committee_members ( id, profile_id, profiles ( full_name, membership_no ) ),
      sub_committee_reports ( id, title, content, status, created_at )
    `)
    .eq('is_active', true)
    .in('id', ids)
    .order('created_at', { ascending: false });

  return data ?? [];
}
