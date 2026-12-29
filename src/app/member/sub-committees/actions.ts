'use server';

import { revalidatePath } from 'next/cache';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { canAccessSubCommittee } from '@/lib/sub-committees/access';

export async function submitSubCommitteeReportAction(formData: FormData) {
  if (!isSupabaseConfigured()) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, role_type')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!profile) return;

  const subCommitteeId = String(formData.get('sub_committee_id') ?? '');
  const title = String(formData.get('title') ?? '').trim();
  const content = String(formData.get('content') ?? '').trim();
  if (!subCommitteeId || !title || !content) return;

  const allowed = await canAccessSubCommittee(supabase, subCommitteeId, profile.id, profile.role_type);
  if (!allowed) return;

  const db = createAdminClient() ?? supabase;
  await db.from('sub_committee_reports').insert({
    sub_committee_id: subCommitteeId,
    author_id: profile.id,
    title,
    content,
    status: 'submitted',
  });

  revalidatePath('/member/sub-committees');
  revalidatePath('/executive/sub-committees');
}

export async function addSubCommitteeMemberAction(formData: FormData) {
  if (!isSupabaseConfigured()) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, role_type')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!profile) return;

  const subCommitteeId = String(formData.get('sub_committee_id') ?? '');
  const memberProfileId = String(formData.get('member_profile_id') ?? '');
  if (!subCommitteeId || !memberProfileId) return;

  const { data: sc } = await supabase
    .from('sub_committees')
    .select('leader_id')
    .eq('id', subCommitteeId)
    .maybeSingle();

  const isLeaderOrAdmin = sc?.leader_id === profile.id || profile.role_type === 'super_admin';
  if (!isLeaderOrAdmin) return;

  const db = createAdminClient() ?? supabase;
  await db.from('sub_committee_members').upsert(
    {
      sub_committee_id: subCommitteeId,
      profile_id: memberProfileId,
    },
    { onConflict: 'sub_committee_id,profile_id' }
  );

  revalidatePath('/member/sub-committees');
  revalidatePath('/executive/sub-committees');
  revalidatePath('/member');
  revalidatePath('/executive');
  revalidatePath('/admin/executives');
  revalidatePath('/admin/sub-committees');
}

export async function updateSubCommitteeInfoAction(formData: FormData) {
  if (!isSupabaseConfigured()) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, role_type')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!profile) return;

  const subCommitteeId = String(formData.get('sub_committee_id') ?? '');
  const name = String(formData.get('name') ?? '').trim();
  const description = String(formData.get('description') ?? '').trim();
  if (!subCommitteeId || !name) return;

  const { data: sc } = await supabase
    .from('sub_committees')
    .select('leader_id')
    .eq('id', subCommitteeId)
    .maybeSingle();

  if (sc?.leader_id !== profile.id && profile.role_type !== 'super_admin') return;

  const db = createAdminClient() ?? supabase;
  await db
    .from('sub_committees')
    .update({ name, description: description || null })
    .eq('id', subCommitteeId);

  revalidatePath('/member/sub-committees');
  revalidatePath('/executive/sub-committees');
  revalidatePath('/member');
  revalidatePath('/executive');
  revalidatePath('/admin/executives');
  revalidatePath('/admin/sub-committees');
}

export async function removeSubCommitteeMemberAction(formData: FormData) {
  if (!isSupabaseConfigured()) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, role_type')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!profile) return;

  const subCommitteeId = String(formData.get('sub_committee_id') ?? '');
  const membershipRowId = String(formData.get('membership_row_id') ?? '');
  if (!subCommitteeId || !membershipRowId) return;

  const { data: sc } = await supabase
    .from('sub_committees')
    .select('leader_id')
    .eq('id', subCommitteeId)
    .maybeSingle();

  if (sc?.leader_id !== profile.id && profile.role_type !== 'super_admin') return;

  const db = createAdminClient() ?? supabase;
  await db.from('sub_committee_members').delete().eq('id', membershipRowId);

  revalidatePath('/member/sub-committees');
  revalidatePath('/executive/sub-committees');
  revalidatePath('/member');
  revalidatePath('/executive');
  revalidatePath('/admin/executives');
  revalidatePath('/admin/sub-committees');
}
