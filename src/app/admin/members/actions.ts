'use server';

import { revalidatePath } from 'next/cache';
import * as XLSX from 'xlsx';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { generateStrongPassword } from '@/lib/auth/password';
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
    .in('status', ['pending', 'interview_scheduled', 'interview_completed'])
    .maybeSingle();

  if (!app) return;

  const { data: reqSetting } = await admin
    .from('system_settings')
    .select('value')
    .eq('key', 'interview_required_before_approval')
    .maybeSingle();
  const interviewRequired = (reqSetting?.value as { enabled?: boolean } | null)?.enabled ?? true;
  if (interviewRequired && app.status !== 'interview_completed') {
    return;
  }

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
      whatsapp: app.whatsapp ?? null,
      email: app.email,
      address: app.address,
      area: app.area ?? null,
      lga: app.lga ?? null,
      dob: app.dob,
      gender: app.gender,
      occupation_or_school: app.occupation_or_school ?? null,
      islamic_education: app.islamic_education ?? null,
      western_education: app.western_education ?? null,
      skills: app.skills ?? null,
      help_area: app.help_area ?? null,
      next_of_kin_name: app.next_of_kin_name ?? null,
      next_of_kin_relationship: app.next_of_kin_relationship ?? null,
      next_of_kin_phone: app.next_of_kin_phone ?? null,
      next_of_kin_address: app.next_of_kin_address ?? null,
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

export async function decideProfileEditAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  if (!ctx || !admin) return;

  const requestId = String(formData.get('request_id') ?? '');
  const decision = String(formData.get('decision') ?? '');
  if (!requestId || !['approved', 'rejected'].includes(decision)) return;

  const { data: req } = await admin
    .from('profile_edit_requests')
    .select('*')
    .eq('id', requestId)
    .eq('status', 'pending')
    .maybeSingle();

  if (!req) return;

  if (decision === 'approved') {
    const proposed = (req.proposed_data ?? {}) as Record<string, unknown>;
    const newEmail = typeof proposed.email === 'string' ? proposed.email : undefined;
    const newPassword = req.new_password ?? undefined;

    if (newEmail || newPassword) {
      await admin.auth.admin.updateUserById(req.user_id, {
        ...(newEmail ? { email: newEmail, email_confirm: true } : {}),
        ...(newPassword ? { password: newPassword } : {}),
      });
    }

    await admin
      .from('profiles')
      .update(proposed)
      .eq('id', req.profile_id);
  }

  await admin
    .from('profile_edit_requests')
    .update({
      status: decision,
      reviewed_by: ctx.profile.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', requestId);

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: `profile_edit_${decision}`,
    targetTable: 'profile_edit_requests',
    targetId: requestId,
  });

  revalidatePath('/admin/members');
  revalidatePath('/member/profile');
  revalidatePath('/executive/profile');
}

export async function createAdminAccountAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  if (!ctx || !admin) return;

  const fullName = String(formData.get('full_name') ?? '').trim();
  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  const password = String(formData.get('password') ?? '');
  if (!fullName || !email || password.length < 8) return;

  const { data: created } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });

  let userId = created?.user?.id ?? null;
  if (!userId) {
    const { data: list } = await admin.auth.admin.listUsers();
    userId = list?.users?.find((u) => u.email?.toLowerCase() === email)?.id ?? null;
    if (userId) {
      await admin.auth.admin.updateUserById(userId, { password, email_confirm: true });
    }
  }
  if (!userId) return;

  await admin.from('profiles').upsert(
    {
      user_id: userId,
      role_type: 'super_admin',
      full_name: fullName,
      email,
      status: 'active',
      joined_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );

  revalidatePath('/admin/members');
}

export async function updateAdminAccountAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  if (!ctx || !admin) return;

  const profileId = String(formData.get('profile_id') ?? '');
  const userId = String(formData.get('user_id') ?? '');
  const fullName = String(formData.get('full_name') ?? '').trim();
  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  const password = String(formData.get('password') ?? '');
  if (!profileId || !userId || !fullName || !email) return;

  await admin.auth.admin.updateUserById(userId, {
    email,
    email_confirm: true,
    ...(password.length >= 8 ? { password } : {}),
  });

  await admin
    .from('profiles')
    .update({
      full_name: fullName,
      email,
    })
    .eq('id', profileId);

  revalidatePath('/admin/members');
}

function normalizeDateString(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // Already YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  // DD/MM/YYYY or MM/DD/YYYY
  const slash = trimmed.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (slash) {
    const [, a, b, y] = slash;
    const month = Number(b) <= 12 ? b.padStart(2, '0') : a.padStart(2, '0');
    const day = Number(b) <= 12 ? a.padStart(2, '0') : b.padStart(2, '0');
    return `${y}-${month}-${day}`;
  }
  const d = new Date(trimmed);
  if (!Number.isNaN(d.getTime())) {
    return d.toISOString().slice(0, 10);
  }
  return null;
}

async function upsertDirectMemberRecord(
  admin: NonNullable<ReturnType<typeof createAdminClient>>,
  input: {
    membershipNo?: string;
    submittedTime?: string;
    fullName: string;
    email: string;
    phone?: string;
    dob?: string;
    address?: string;
    nationality?: string;
    occupation?: string;
    password?: string;
    activitiesNote?: string;
  }
): Promise<{ ok: boolean; error?: string }> {
  const email = input.email.trim().toLowerCase();
  if (!email || !input.fullName.trim()) {
    return { ok: false, error: 'Missing Full Name or E-Mail' };
  }

  const password = input.password && input.password.length >= 6 ? input.password : generateStrongPassword();
  let membershipNo = input.membershipNo?.trim();
  if (!membershipNo) {
    const { data: memNoData } = await admin.rpc('generate_membership_no');
    membershipNo = String(memNoData ?? `KYCQRDC-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`);
  }

  const { data: createdUser, error: createErr } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: input.fullName.trim() },
  });

  let userId = createdUser?.user?.id ?? null;
  if (!userId) {
    const { data: list } = await admin.auth.admin.listUsers({ perPage: 1000 });
    userId = list?.users?.find((u) => u.email?.toLowerCase() === email)?.id ?? null;
    if (userId && input.password && input.password.length >= 6) {
      await admin.auth.admin.updateUserById(userId, { password: input.password, email_confirm: true });
    }
  }

  if (!userId) {
    return { ok: false, error: createErr?.message ?? `Could not create auth user for ${email}` };
  }

  const parsedDate = input.submittedTime ? new Date(input.submittedTime) : new Date();
  const joinedAt = Number.isNaN(parsedDate.getTime()) ? new Date().toISOString() : parsedDate.toISOString();

  const { error: profErr } = await admin.from('profiles').upsert(
    {
      user_id: userId,
      membership_no: membershipNo,
      role_type: 'member',
      full_name: input.fullName.trim(),
      email,
      phone: input.phone?.trim() || null,
      dob: normalizeDateString(input.dob),
      address: input.address?.trim() || null,
      nationality: input.nationality?.trim() || null,
      occupation: input.occupation?.trim() || null,
      activities_note: input.activitiesNote?.trim() || null,
      status: 'active',
      joined_at: joinedAt,
    },
    { onConflict: 'user_id' }
  );

  if (profErr) {
    return { ok: false, error: profErr.message };
  }

  return { ok: true };
}

export async function createDirectMemberAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  if (!ctx || !admin) return;

  await upsertDirectMemberRecord(admin, {
    membershipNo: String(formData.get('membership_no') ?? ''),
    submittedTime: String(formData.get('submitted_time') ?? ''),
    fullName: String(formData.get('full_name') ?? ''),
    email: String(formData.get('email') ?? ''),
    phone: String(formData.get('phone') ?? ''),
    dob: String(formData.get('dob') ?? ''),
    address: String(formData.get('address') ?? ''),
    nationality: String(formData.get('nationality') ?? ''),
    occupation: String(formData.get('occupation') ?? ''),
    password: String(formData.get('password') ?? ''),
    activitiesNote: String(formData.get('activities_note') ?? ''),
  });

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: 'create_direct_member',
    targetTable: 'profiles',
    newData: { email: String(formData.get('email') ?? '') },
  });

  revalidatePath('/admin/members');
}

function pickField(row: Record<string, unknown>, keys: string[]): string {
  const normalized = new Map<string, unknown>();
  for (const [k, v] of Object.entries(row)) {
    normalized.set(k.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_'), v);
  }
  for (const key of keys) {
    const val = normalized.get(key);
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return '';
}

export async function importMembersCsvAction(
  _prev: { success?: string; error?: string },
  formData: FormData
): Promise<{ success?: string; error?: string }> {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  if (!ctx || !admin) {
    return { error: 'Admin permissions or SUPABASE_SERVICE_ROLE_KEY not configured.' };
  }

  const file = formData.get('csv_file') as File | null;
  if (!file || file.size === 0) {
    return { error: 'Please select a CSV or Excel file to upload.' };
  }

  try {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);

    if (rows.length === 0) {
      return { error: 'The uploaded file has no data rows.' };
    }

    let imported = 0;
    let firstError: string | undefined;
    for (const row of rows) {
      const fullName = pickField(row, ['full_name', 'fullname', 'name']);
      const email = pickField(row, ['e_mail', 'email', 'gmail']);
      if (!fullName || !email) continue;

      const res = await upsertDirectMemberRecord(admin, {
        membershipNo: pickField(row, ['id_no', 'id_no_', 'membership_no', 'id']),
        submittedTime: pickField(row, ['submitted_time', 'submitted_at', 'joined_at']),
        fullName,
        email,
        phone: pickField(row, ['mobile_number', 'phone', 'phone_number', 'mobile']),
        dob: pickField(row, ['date_of_birth', 'dob']),
        address: pickField(row, ['address', 'residential_address']),
        nationality: pickField(row, ['nationality']),
        occupation: pickField(row, ['occupation']),
        password: pickField(row, ['password']),
        activitiesNote: pickField(row, [
          'write_short_note_about_our_activities',
          'short_note_about_our_activities',
          'activities_note',
          'note',
        ]),
      });
      if (res.ok) {
        imported++;
      } else if (!firstError) {
        firstError = res.error;
      }
    }

    await writeAuditLog({
      actorUserId: ctx.user.id,
      actorProfileId: ctx.profile.id,
      action: 'import_members_csv',
      targetTable: 'profiles',
      newData: { imported },
    });

    revalidatePath('/admin/members');
    if (imported > 0) {
      return {
        success: `Successfully imported ${imported} member(s).${firstError ? ` (Some rows skipped: ${firstError})` : ''}`,
      };
    }
    return {
      error: firstError
        ? `Import failed: ${firstError}`
        : 'No valid rows found. Ensure "Full Name" and "E-Mail" columns exist.',
    };
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Failed to parse CSV/Excel file.' };
  }
}
