'use server';

import { revalidatePath } from 'next/cache';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { writeAuditLog } from '@/lib/auth/audit';
import {
  sendEmail,
  buildApplicationAcceptedEmail,
  buildApplicationRejectedEmail,
} from '@/lib/email/resend';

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

export async function approveApplicationAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  if (!ctx || !admin) return;

  const appId = String(formData.get('application_id') ?? '');
  if (!appId) return;

  const { data: app } = await admin
    .from('member_applications')
    .select('*')
    .eq('id', appId)
    .eq('status', 'pending')
    .maybeSingle();

  if (!app) return;

  // Generate membership number via DB function
  const { data: memNoData } = await admin.rpc('generate_membership_no');
  const membershipNo = String(memNoData ?? `KYCQRDC-${new Date().getFullYear()}-0001`);

  // Create auth user (if not existing)
  const { data: createdUser, error: userErr } = await admin.auth.admin.createUser({
    email: app.email,
    email_confirm: true,
    user_metadata: { full_name: app.full_name },
  });

  if (userErr && !userErr.message.toLowerCase().includes('already')) {
    return;
  }

  let userId = createdUser?.user?.id ?? null;
  if (!userId) {
    const { data: list } = await admin.auth.admin.listUsers();
    userId = list?.users?.find((u) => u.email?.toLowerCase() === app.email.toLowerCase())?.id ?? null;
  }

  if (!userId) return;

  // Create profile
  await admin.from('profiles').upsert(
    {
      user_id: userId,
      membership_no: membershipNo,
      role_type: 'member',
      full_name: app.full_name,
      photo_url: app.photo_url,
      phone: app.phone,
      email: app.email,
      address: app.address,
      dob: app.dob,
      gender: app.gender,
      is_under_18: app.is_under_18,
      guardian_name: app.guardian_name,
      guardian_contact: app.guardian_phone,
      status: 'active',
      joined_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );

  await admin
    .from('member_applications')
    .update({
      status: 'accepted',
      reviewed_by: ctx.profile.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', appId);

  // Generate secure password setup link
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
  const { data: linkData } = await admin.auth.admin.generateLink({
    type: 'recovery',
    email: app.email,
    options: { redirectTo: `${appUrl}/auth/set-password` },
  });
  const setupLink = linkData?.properties?.action_link ?? `${appUrl}/login`;

  // Fetch joining & ID card fees from system_settings
  const { data: feeRows } = await admin
    .from('system_settings')
    .select('key, value')
    .in('key', ['fee_member_joining', 'fee_member_id_card']);

  const joiningFee = Number(
    (feeRows?.find((r) => r.key === 'fee_member_joining')?.value as { amount?: number })?.amount ?? 1500
  );
  const idCardFee = Number(
    (feeRows?.find((r) => r.key === 'fee_member_id_card')?.value as { amount?: number })?.amount ?? 1000
  );

  const mail = buildApplicationAcceptedEmail({
    fullName: app.full_name,
    membershipNo,
    setupLink,
    joiningFee,
    idCardFee,
  });
  await sendEmail({ to: app.email, subject: mail.subject, html: mail.html });

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: 'approve_member_application',
    targetTable: 'member_applications',
    targetId: appId,
    newData: { membershipNo, email: app.email },
  });

  revalidatePath('/admin/members');
}

export async function rejectApplicationAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  if (!ctx || !admin) return;

  const appId = String(formData.get('application_id') ?? '');
  const reason = String(formData.get('decision_reason') ?? '').trim();
  if (!appId) return;

  const { data: app } = await admin
    .from('member_applications')
    .select('full_name, email')
    .eq('id', appId)
    .maybeSingle();

  if (!app) return;

  await admin
    .from('member_applications')
    .update({
      status: 'rejected',
      decision_reason: reason || null,
      reviewed_by: ctx.profile.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', appId);

  const mail = buildApplicationRejectedEmail(app.full_name, reason);
  await sendEmail({ to: app.email, subject: mail.subject, html: mail.html });

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: 'reject_member_application',
    targetTable: 'member_applications',
    targetId: appId,
    reason: reason || null,
  });

  revalidatePath('/admin/members');
}

export async function updateMemberStatusAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  if (!ctx || !admin) return;

  const profileId = String(formData.get('profile_id') ?? '');
  const nextStatus = String(formData.get('status') ?? '');
  if (!profileId || !['active', 'suspended', 'removed'].includes(nextStatus)) return;

  await admin.from('profiles').update({ status: nextStatus }).eq('id', profileId);

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: `member_status_${nextStatus}`,
    targetTable: 'profiles',
    targetId: profileId,
    newData: { status: nextStatus },
  });

  revalidatePath('/admin/members');
}

export async function updateMembershipNoAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  if (!ctx || !admin) return;

  const profileId = String(formData.get('profile_id') ?? '');
  const membershipNo = String(formData.get('membership_no') ?? '').trim();
  if (!profileId || !membershipNo) return;

  await admin.from('profiles').update({ membership_no: membershipNo }).eq('id', profileId);

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: 'update_membership_no',
    targetTable: 'profiles',
    targetId: profileId,
    newData: { membership_no: membershipNo },
  });

  revalidatePath('/admin/members');
}

export async function adminChangePasswordAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  if (!ctx || !admin) return;

  const userId = String(formData.get('user_id') ?? '').trim();
  const newPassword = String(formData.get('new_password') ?? '');
  if (!userId || newPassword.length < 8) return;

  await admin.auth.admin.updateUserById(userId, {
    password: newPassword,
    email_confirm: true,
  });

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: 'admin_change_user_password',
    targetTable: 'profiles',
    targetId: userId,
  });

  revalidatePath('/admin/members');
}
