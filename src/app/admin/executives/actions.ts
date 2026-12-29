'use server';

import { revalidatePath } from 'next/cache';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { writeAuditLog } from '@/lib/auth/audit';

async function requireSuperAdmin() {
  if (!isSupabaseConfigured()) return null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, role_type')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!profile || profile.role_type !== 'super_admin') return null;
  return { user, profile, supabase };
}

export async function createOfficeAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  if (!ctx) return;

  const nameEn = String(formData.get('name_en') ?? '').trim();
  const dutiesEn = String(formData.get('duties_en') ?? '').trim();
  if (!nameEn) return;

  const slug = nameEn.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/(^_|_$)/g, '');
  await ctx.supabase.from('roles_and_offices').insert({
    slug,
    name_en: nameEn,
    duties_en: dutiesEn || null,
    is_executive: true,
    is_active: true,
  });

  revalidatePath('/admin/executives');
  revalidatePath('/executives');
}

export async function updateOfficeAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  if (!ctx) return;

  const officeId = String(formData.get('office_id') ?? '');
  const nameEn = String(formData.get('name_en') ?? '').trim();
  const dutiesEn = String(formData.get('duties_en') ?? '').trim();
  if (!officeId || !nameEn) return;

  await ctx.supabase
    .from('roles_and_offices')
    .update({ name_en: nameEn, duties_en: dutiesEn || null })
    .eq('id', officeId);

  revalidatePath('/admin/executives');
  revalidatePath('/executives');
}

export async function removeOfficeAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  if (!ctx) return;

  const officeId = String(formData.get('office_id') ?? '');
  if (!officeId) return;

  await ctx.supabase
    .from('office_tenures')
    .update({ is_active: false })
    .eq('office_id', officeId);

  await ctx.supabase
    .from('roles_and_offices')
    .update({ is_active: false })
    .eq('id', officeId);

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: 'remove_executive_office',
    targetTable: 'roles_and_offices',
    targetId: officeId,
  });

  revalidatePath('/admin/executives');
  revalidatePath('/executives');
}

export async function assignTenureAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  if (!ctx) return;

  const profileId = String(formData.get('profile_id') ?? '');
  const officeId = String(formData.get('office_id') ?? '');
  const termNumber = Number(formData.get('term_number') ?? 1);
  const startDate = String(formData.get('start_date') ?? '');
  const endDate = String(formData.get('end_date') ?? '');
  const appointment = String(formData.get('appointment') ?? 'elected');

  if (!profileId || !officeId || !startDate || !endDate) return;
  if (termNumber < 1 || termNumber > 2) return;

  const db = createAdminClient() ?? ctx.supabase;

  // Prevent appointing an office that already has an active executive
  const { count: occupiedCount } = await db
    .from('office_tenures')
    .select('*', { count: 'exact', head: true })
    .eq('office_id', officeId)
    .eq('is_active', true);

  if (occupiedCount && occupiedCount > 0) return;

  await db.from('office_tenures').insert({
    profile_id: profileId,
    office_id: officeId,
    term_number: termNumber,
    start_date: startDate,
    end_date: endDate,
    appointment,
    is_active: true,
  });

  await db
    .from('profiles')
    .update({ role_type: 'executive' })
    .eq('id', profileId)
    .neq('role_type', 'super_admin');

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: 'assign_executive_tenure',
    targetTable: 'office_tenures',
    targetId: profileId,
    newData: { officeId, termNumber, startDate, endDate, appointment },
  });

  revalidatePath('/admin/executives');
  revalidatePath('/executives');
}

export async function changeExecutivePositionAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  if (!ctx) return;

  const tenureId = String(formData.get('tenure_id') ?? '');
  const newOfficeId = String(formData.get('office_id') ?? '');
  if (!tenureId || !newOfficeId) return;

  const db = createAdminClient() ?? ctx.supabase;

  // Prevent switching to an office already held by another active executive
  const { count: occupiedCount } = await db
    .from('office_tenures')
    .select('*', { count: 'exact', head: true })
    .eq('office_id', newOfficeId)
    .eq('is_active', true)
    .neq('id', tenureId);

  if (occupiedCount && occupiedCount > 0) return;

  await db
    .from('office_tenures')
    .update({ office_id: newOfficeId })
    .eq('id', tenureId);

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: 'change_executive_position',
    targetTable: 'office_tenures',
    targetId: tenureId,
    newData: { office_id: newOfficeId },
  });

  revalidatePath('/admin/executives');
  revalidatePath('/executives');
}

export async function removeExecutiveAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  if (!ctx) return;

  const tenureId = String(formData.get('tenure_id') ?? '');
  const profileId = String(formData.get('profile_id') ?? '');
  if (!tenureId || !profileId) return;

  await ctx.supabase
    .from('office_tenures')
    .update({ is_active: false })
    .eq('id', tenureId);

  const { count } = await ctx.supabase
    .from('office_tenures')
    .select('*', { count: 'exact', head: true })
    .eq('profile_id', profileId)
    .eq('is_active', true);

  if (!count || count === 0) {
    await ctx.supabase
      .from('profiles')
      .update({ role_type: 'member' })
      .eq('id', profileId)
      .neq('role_type', 'super_admin');
  }

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: 'remove_executive',
    targetTable: 'office_tenures',
    targetId: tenureId,
  });

  revalidatePath('/admin/executives');
  revalidatePath('/executives');
}

export async function assignTaskAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  if (!ctx) return;

  const profileIds = formData.getAll('assigned_to_profile_ids').map((v) => String(v)).filter(Boolean);
  const singleId = String(formData.get('assigned_to_profile_id') ?? '').trim();
  const targets = profileIds.length > 0 ? profileIds : singleId ? [singleId] : [];
  const title = String(formData.get('title') ?? '').trim();
  const cadence = String(formData.get('cadence') ?? 'ad_hoc');
  const dueDate = String(formData.get('due_date') ?? '');
  const description = String(formData.get('description') ?? '').trim();

  if (targets.length === 0 || !title) return;

  const db = createAdminClient() ?? ctx.supabase;
  await db.from('tasks').insert(
    targets.map((profileId) => ({
      assigned_to_profile_id: profileId,
      assigned_by: ctx.profile.id,
      title,
      description: description || null,
      cadence,
      due_date: dueDate || null,
      status: 'pending',
    }))
  );

  revalidatePath('/admin/executives');
  revalidatePath('/executive');
}

export async function reviewExecutiveReportAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  if (!ctx) return;

  const reportId = String(formData.get('report_id') ?? '');
  const reviewNotes = String(formData.get('review_notes') ?? '').trim();
  const publishToMembers = formData.get('publish_to_members') === 'on';
  if (!reportId) return;

  await ctx.supabase
    .from('executive_reports')
    .update({
      status: 'reviewed',
      reviewed_by: ctx.profile.id,
      reviewed_at: new Date().toISOString(),
      review_notes: reviewNotes || null,
      shared_with_members: publishToMembers,
    })
    .eq('id', reportId);

  revalidatePath('/admin/executives');
  revalidatePath('/executive');
  revalidatePath('/member/reports');
}

export async function createSubCommitteeAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  if (!ctx) return;

  const name = String(formData.get('name') ?? '').trim();
  const description = String(formData.get('description') ?? '').trim();
  const leaderId = String(formData.get('leader_id') ?? '');
  const memberIds = formData.getAll('member_ids').map((v) => String(v)).filter(Boolean);
  if (!name) return;

  const { data: sc } = await ctx.supabase
    .from('sub_committees')
    .insert({
      name,
      description: description || null,
      leader_id: leaderId || null,
    })
    .select('id')
    .single();

  if (sc && memberIds.length > 0) {
    const uniqueIds = Array.from(new Set(memberIds));
    await ctx.supabase.from('sub_committee_members').insert(
      uniqueIds.map((profileId) => ({
        sub_committee_id: sc.id,
        profile_id: profileId,
      }))
    );
  }

  revalidatePath('/admin/executives');
  revalidatePath('/admin/sub-committees');
  revalidatePath('/member/sub-committees');
  revalidatePath('/executive/sub-committees');
  revalidatePath('/member');
  revalidatePath('/executive');
}

export async function updateSubCommitteeAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  if (!ctx) return;

  const id = String(formData.get('sub_committee_id') ?? '');
  const name = String(formData.get('name') ?? '').trim();
  const description = String(formData.get('description') ?? '').trim();
  const leaderId = String(formData.get('leader_id') ?? '');
  if (!id || !name) return;

  await ctx.supabase
    .from('sub_committees')
    .update({
      name,
      description: description || null,
      leader_id: leaderId || null,
    })
    .eq('id', id);

  revalidatePath('/admin/executives');
  revalidatePath('/admin/sub-committees');
  revalidatePath('/member/sub-committees');
  revalidatePath('/executive/sub-committees');
  revalidatePath('/member');
  revalidatePath('/executive');
}

export async function removeSubCommitteeAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  if (!ctx) return;

  const id = String(formData.get('sub_committee_id') ?? '');
  if (!id) return;

  await ctx.supabase
    .from('sub_committees')
    .update({ is_active: false })
    .eq('id', id);

  revalidatePath('/admin/executives');
  revalidatePath('/admin/sub-committees');
  revalidatePath('/member/sub-committees');
  revalidatePath('/executive/sub-committees');
  revalidatePath('/member');
  revalidatePath('/executive');
}
