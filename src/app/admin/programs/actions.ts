'use server';

import { revalidatePath } from 'next/cache';
import * as XLSX from 'xlsx';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { uploadToBucket } from '@/lib/supabase/storage';
import { generateStrongPassword } from '@/lib/auth/password';
import { writeAuditLog } from '@/lib/auth/audit';
import { sendEmail } from '@/lib/email/resend';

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

export async function verifySchoolPaymentAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  if (!ctx || !admin) return;

  const schoolId = String(formData.get('school_id') ?? '');
  if (!schoolId) return;

  await admin
    .from('schools')
    .update({
      payment_verified: true,
      payment_verified_by: ctx.profile.id,
      payment_verified_at: new Date().toISOString(),
    })
    .eq('id', schoolId);

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: 'verify_school_payment',
    targetTable: 'schools',
    targetId: schoolId,
  });

  revalidatePath('/admin/schools');
  revalidatePath('/admin/programs');
}

export async function decideSchoolAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  if (!ctx || !admin) return;

  const schoolId = String(formData.get('school_id') ?? '');
  const decision = String(formData.get('decision') ?? '');
  const reason = String(formData.get('reason') ?? '').trim();
  if (!schoolId || !['approved', 'rejected'].includes(decision)) return;

  const { data: school } = await admin.from('schools').select('*').eq('id', schoolId).maybeSingle();
  if (!school) return;

  if (decision === 'approved') {
    const { data: createdUser } = await admin.auth.admin.createUser({
      email: school.email,
      email_confirm: true,
      user_metadata: { full_name: school.name },
    });

    let userId = createdUser?.user?.id ?? null;
    if (!userId) {
      const { data: list } = await admin.auth.admin.listUsers();
      userId = list?.users?.find((u) => u.email?.toLowerCase() === school.email.toLowerCase())?.id ?? null;
    }

    if (userId) {
      const { data: schoolCodeData } = await admin.rpc('generate_school_code');
      const schoolCode = String(schoolCodeData ?? `KYCQRDC/SCH/${Date.now().toString().slice(-3)}`);

      const { data: prof } = await admin
        .from('profiles')
        .upsert(
          {
            user_id: userId,
            role_type: 'school',
            full_name: school.name,
            email: school.email,
            phone: school.phone,
            address: school.address,
            status: 'active',
          },
          { onConflict: 'user_id' }
        )
        .select('id')
        .single();

      await admin
        .from('schools')
        .update({
          user_id: userId,
          profile_id: prof?.id ?? null,
          school_code: school.school_code ?? schoolCode,
          status: 'approved',
          reviewed_by: ctx.profile.id,
          reviewed_at: new Date().toISOString(),
        })
        .eq('id', schoolId);

      // Record verified initial registration payment if provided
      if (Number(school.payment_amount ?? 0) > 0) {
        await admin.from('payments').insert({
          payer_type: 'school',
          school_id: schoolId,
          amount: Number(school.payment_amount),
          method: school.payment_method === 'cash' ? 'cash' : 'bank_transfer',
          reference: `REG-${schoolCode}`,
          receiving_officer_id: ctx.profile.id,
          receipt_no: `SCHREG-${Date.now().toString(36).toUpperCase()}`,
          receipt_url: school.payment_receipt_url ?? null,
          status: 'recorded',
        });
      }

      const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
      const { data: linkData } = await admin.auth.admin.generateLink({
        type: 'recovery',
        email: school.email,
        options: { redirectTo: `${appUrl}/auth/set-password` },
      });
      const setupLink = linkData?.properties?.action_link ?? `${appUrl}/login`;

      await sendEmail({
        to: school.email,
        subject: 'KYCQRDC School Registration Approved!',
        html: `<p>Assalamu Alaikum,</p><p><strong>${school.name}</strong> has been approved!</p><p><strong>School ID:</strong> ${school.school_code ?? schoolCode}<br/><strong>Username:</strong> ${school.school_code ?? schoolCode} or ${school.email}</p><p>Create your password using this secure link: <a href="${setupLink}">Create Your Password</a></p>`,
      });
      revalidatePath('/admin/programs');
      revalidatePath('/admin/schools');
    }
  } else {
    await admin
      .from('schools')
      .update({
        status: 'rejected',
        decision_reason: reason || null,
        reviewed_by: ctx.profile.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', schoolId);

    await sendEmail({
      to: school.email,
      subject: 'Update on Your KYCQRDC School Registration',
      html: `<p>Assalamu Alaikum,</p><p>Your registration for <strong>${school.name}</strong> was not approved at this time.${reason ? ` Reason: ${reason}` : ''}</p>`,
    });
  }

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: `school_${decision}`,
    targetTable: 'schools',
    targetId: schoolId,
    reason: reason || null,
  });

  revalidatePath('/admin/programs');
  revalidatePath('/admin/schools');
}

export async function createProgramAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  if (!ctx) return;

  const titleEn = String(formData.get('title_en') ?? '').trim();
  const programType = String(formData.get('program_type') ?? 'other');
  const description = String(formData.get('description') ?? '').trim();
  const startDate = String(formData.get('start_date') ?? '');
  const deadline = String(formData.get('registration_deadline') ?? '');
  const baseFee = Number(formData.get('base_fee') ?? 0);
  const studentFee = Number(formData.get('student_registration_fee') ?? 0);
  const maxStudentsRaw = String(formData.get('max_students_per_school') ?? '').trim();
  const minAgeRaw = String(formData.get('min_age') ?? '').trim();
  const maxAgeRaw = String(formData.get('max_age') ?? '').trim();
  const allowedClasses = String(formData.get('allowed_classes') ?? '').trim();
  const feeType = String(formData.get('fee_type') ?? 'per_school');
  const isYearly = formData.get('is_yearly') === 'on';

  if (!titleEn) return;

  const db = createAdminClient() ?? ctx.supabase;
  const { error: insErr } = await db.from('programs').insert({
    title_en: titleEn,
    program_type: programType,
    description: description || null,
    start_date: startDate || null,
    registration_deadline: deadline || null,
    base_fee: Number.isFinite(baseFee) ? baseFee : 0,
    student_registration_fee: Number.isFinite(studentFee) ? studentFee : 0,
    max_students_per_school: maxStudentsRaw ? Number(maxStudentsRaw) : null,
    min_age: minAgeRaw ? Number(minAgeRaw) : null,
    max_age: maxAgeRaw ? Number(maxAgeRaw) : null,
    allowed_classes: allowedClasses || null,
    fee_type: feeType,
    is_yearly: isYearly,
    school_discount_pct: 30,
    is_published: true,
    created_by: ctx.profile.id,
  });

  if (insErr) {
    // Fallback to base columns if Phase 10 columns haven't been migrated yet
    await db.from('programs').insert({
      title_en: titleEn,
      program_type: programType,
      description: description || null,
      start_date: startDate || null,
      registration_deadline: deadline || null,
      base_fee: Number.isFinite(baseFee) ? baseFee : 0,
      fee_type: feeType,
      school_discount_pct: 30,
      is_published: true,
      created_by: ctx.profile.id,
    });
  }

  revalidatePath('/admin/programs');
  revalidatePath('/admin/programs/manage');
  revalidatePath('/admin/accounts');
  revalidatePath('/programs');
  revalidatePath('/');
  revalidatePath('/school-register');
  revalidatePath('/school');
}

export async function updateProgramAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  if (!ctx) return;

  const programId = String(formData.get('program_id') ?? '');
  const titleEn = String(formData.get('title_en') ?? '').trim();
  const programType = String(formData.get('program_type') ?? '').trim();
  const description = String(formData.get('description') ?? '').trim();
  const startDate = String(formData.get('start_date') ?? '').trim();
  const endDate = String(formData.get('end_date') ?? '').trim();
  const deadline = String(formData.get('registration_deadline') ?? '').trim();
  const baseFee = Number(formData.get('base_fee') ?? 0);
  const studentFee = Number(formData.get('student_registration_fee') ?? 0);
  const maxStudentsRaw = String(formData.get('max_students_per_school') ?? '').trim();
  const isPublishedRaw = formData.get('is_published');
  if (!programId || !titleEn) return;

  const admin = createAdminClient();
  const db = admin ?? ctx.supabase;
  const updatePayload: Record<string, unknown> = {
    title_en: titleEn,
    base_fee: Number.isFinite(baseFee) ? baseFee : 0,
    student_registration_fee: Number.isFinite(studentFee) ? studentFee : 0,
    max_students_per_school: maxStudentsRaw ? Number(maxStudentsRaw) : null,
  };
  if (programType) updatePayload.program_type = programType;
  if (formData.has('description')) updatePayload.description = description || null;
  if (formData.has('start_date')) updatePayload.start_date = startDate || null;
  if (formData.has('end_date')) updatePayload.end_date = endDate || null;
  if (formData.has('registration_deadline')) updatePayload.registration_deadline = deadline || null;
  if (isPublishedRaw !== null) updatePayload.is_published = String(isPublishedRaw) === 'true' || String(isPublishedRaw) === 'on';

  await db.from('programs').update(updatePayload).eq('id', programId);

  revalidatePath('/admin/programs');
  revalidatePath('/admin/programs/manage');
  revalidatePath('/programs');
  revalidatePath('/');
  revalidatePath('/school-register');
  revalidatePath('/school');
}

export async function togglePublishProgramAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  if (!ctx) return;

  const programId = String(formData.get('program_id') ?? '');
  const publish = String(formData.get('publish') ?? '') === 'true';
  if (!programId) return;

  const admin = createAdminClient();
  const db = admin ?? ctx.supabase;
  await db.from('programs').update({ is_published: publish }).eq('id', programId);

  revalidatePath('/admin/programs');
  revalidatePath('/admin/programs/manage');
  revalidatePath('/programs');
  revalidatePath('/');
  revalidatePath('/school-register');
  revalidatePath('/school');
}

export async function permanentDeleteProgramAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  if (!ctx) return;

  const programId = String(formData.get('program_id') ?? '');
  if (!programId) return;

  const admin = createAdminClient();
  const db = admin ?? ctx.supabase;

  const [{ count: reqCount }, { count: studentCount }, { count: invCount }, { count: payCount }] =
    await Promise.all([
      db.from('school_program_requests').select('id', { count: 'exact', head: true }).eq('program_id', programId),
      db.from('program_students').select('id', { count: 'exact', head: true }).eq('program_id', programId),
      db.from('invoices_and_charges').select('id', { count: 'exact', head: true }).eq('program_id', programId),
      db.from('payments').select('id', { count: 'exact', head: true }).eq('program_id', programId),
    ]);

  const hasRecords =
    (reqCount ?? 0) > 0 || (studentCount ?? 0) > 0 || (invCount ?? 0) > 0 || (payCount ?? 0) > 0;

  if (!hasRecords) {
    await db.from('programs').delete().eq('id', programId);
  }

  revalidatePath('/admin/programs');
  revalidatePath('/admin/programs/manage');
  revalidatePath('/programs');
  revalidatePath('/');
  revalidatePath('/school-register');
  revalidatePath('/school');
}

export async function removeProgramAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  if (!ctx) return;

  const programId = String(formData.get('program_id') ?? '');
  if (!programId) return;

  const admin = createAdminClient();
  const db = admin ?? ctx.supabase;

  await db
    .from('programs')
    .update({
      is_archived: true,
      is_published: false,
      archived_at: new Date().toISOString(),
    })
    .eq('id', programId);

  revalidatePath('/admin/programs');
  revalidatePath('/admin/programs/manage');
  revalidatePath('/programs');
  revalidatePath('/');
  revalidatePath('/school-register');
  revalidatePath('/school');
}

export async function restoreProgramAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  if (!ctx) return;

  const programId = String(formData.get('program_id') ?? '');
  if (!programId) return;

  const admin = createAdminClient();
  const db = admin ?? ctx.supabase;
  await db
    .from('programs')
    .update({
      is_archived: false,
      archived_at: null,
      is_published: true,
    })
    .eq('id', programId);

  revalidatePath('/admin/programs');
  revalidatePath('/admin/programs/manage');
  revalidatePath('/programs');
  revalidatePath('/');
  revalidatePath('/school-register');
  revalidatePath('/school');
}

export async function createVenueAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  if (!ctx) return;

  const name = String(formData.get('name') ?? '').trim();
  const address = String(formData.get('address') ?? '').trim();
  const capacityRaw = String(formData.get('capacity') ?? '').trim();
  if (!name) return;

  await ctx.supabase.from('venues').insert({
    name,
    address: address || null,
    capacity: capacityRaw ? Number(capacityRaw) : null,
  });

  revalidatePath('/admin/programs');
}

export async function updateVenueAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  if (!ctx) return;

  const venueId = String(formData.get('venue_id') ?? '');
  const name = String(formData.get('name') ?? '').trim();
  const address = String(formData.get('address') ?? '').trim();
  const capacityRaw = String(formData.get('capacity') ?? '').trim();
  if (!venueId || !name) return;

  await ctx.supabase
    .from('venues')
    .update({
      name,
      address: address || null,
      capacity: capacityRaw ? Number(capacityRaw) : null,
    })
    .eq('id', venueId);

  revalidatePath('/admin/programs');
}

export async function removeVenueAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  if (!ctx) return;

  const venueId = String(formData.get('venue_id') ?? '');
  if (!venueId) return;

  await ctx.supabase.from('venues').delete().eq('id', venueId);
  revalidatePath('/admin/programs');
}

export async function toggleSchoolDiscountAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  if (!ctx) return;

  const schoolId = String(formData.get('school_id') ?? '');
  const enable = formData.get('has_system_discount') === 'true';
  if (!schoolId) return;

  await ctx.supabase
    .from('schools')
    .update({ has_system_discount: enable })
    .eq('id', schoolId);

  revalidatePath('/admin/programs');
  revalidatePath('/school');
}

export async function decideSchoolProgramRequestAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  if (!ctx) return;

  const reqId = String(formData.get('request_id') ?? '');
  const status = String(formData.get('status') ?? '');
  const totalAmountRaw = String(formData.get('assigned_total_amount') ?? '').trim();
  const maxStudentsRaw = String(formData.get('max_students_override') ?? '').trim();
  if (!reqId || !['accepted', 'rejected'].includes(status)) return;

  await ctx.supabase
    .from('school_program_requests')
    .update({
      status,
      assigned_total_amount: totalAmountRaw ? Number(totalAmountRaw) : null,
      max_students_override: maxStudentsRaw ? Number(maxStudentsRaw) : null,
      reviewed_by: ctx.profile.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', reqId);

  revalidatePath('/admin/programs');
  revalidatePath('/school');
}

export async function saveJudgeScoreAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  if (!ctx) return;

  const programId = String(formData.get('program_id') ?? '');
  const studentId = String(formData.get('student_id') ?? '');
  const subjectName = String(formData.get('subject_name') ?? '').trim();
  const judgeName = String(formData.get('judge_name') ?? '').trim();
  const score = Number(formData.get('score') ?? 0);
  const grade = String(formData.get('grade') ?? '').trim();
  const rank = Number(formData.get('rank') ?? 0);
  const publish = formData.get('is_published') === 'on';

  if (!programId || !studentId) return;

  await ctx.supabase.from('competition_scores').upsert(
    {
      program_id: programId,
      student_id: studentId,
      subject_name: subjectName || null,
      judge_name: judgeName || null,
      score,
      grade: grade || null,
      rank: rank > 0 ? rank : null,
      is_published: publish,
    },
    { onConflict: 'program_id,student_id' }
  );

  revalidatePath('/admin/programs');
  revalidatePath('/school');
}

export async function addProgramSubjectAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  if (!ctx) return;

  const programId = String(formData.get('program_id') ?? '');
  const name = String(formData.get('name') ?? '').trim();
  const category = String(formData.get('category') ?? '').trim();
  if (!programId || !name) return;

  await ctx.supabase.from('program_subjects').insert({
    program_id: programId,
    name,
    category: category || null,
  });

  revalidatePath('/admin/programs');
}

export async function removeProgramSubjectAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  if (!ctx) return;

  const subjectId = String(formData.get('subject_id') ?? '');
  if (!subjectId) return;

  await ctx.supabase.from('program_subjects').delete().eq('id', subjectId);
  revalidatePath('/admin/programs');
}

export async function saveCertificateAction(formData: FormData) {
  if (!isSupabaseConfigured()) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, role_type, status')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!profile || profile.status !== 'active' || !['super_admin', 'executive'].includes(profile.role_type)) {
    return;
  }

  const programId = String(formData.get('program_id') ?? '');
  const studentId = String(formData.get('student_id') ?? '');
  const delivery = String(formData.get('certificate_delivery') ?? 'online') === 'physical' ? 'physical' : 'online';
  const physicalCollected = formData.get('physical_collected') === 'on';
  const certFile = formData.get('certificate_file') as File | null;

  if (!programId || !studentId) return;

  let certificateUrl: string | null = null;
  if (delivery === 'online' && certFile && certFile.size > 0) {
    const path = `certificates/${programId}/${studentId}-${Date.now()}.jpg`;
    const { publicUrl } = await uploadToBucket({
      bucket: 'certificates',
      path,
      file: certFile,
      fallbackClient: supabase,
    });
    certificateUrl = publicUrl ?? null;
  }

  const certCode = `CERT-${Date.now().toString(36).toUpperCase()}`;

  await supabase.from('competition_scores').upsert(
    {
      program_id: programId,
      student_id: studentId,
      certificate_delivery: delivery,
      ...(certificateUrl ? { certificate_url: certificateUrl } : {}),
      physical_collected: delivery === 'physical' ? physicalCollected : false,
      collected_at: delivery === 'physical' && physicalCollected ? new Date().toISOString() : null,
      certificate_code: certCode,
      is_published: true,
    },
    { onConflict: 'program_id,student_id' }
  );

  revalidatePath('/admin/programs');
  revalidatePath('/executive/certificates');
  revalidatePath('/school');
}

async function upsertDirectSchoolRecord(
  admin: NonNullable<ReturnType<typeof createAdminClient>>,
  reviewerProfileId: string,
  input: {
    name: string;
    address: string;
    headName: string;
    phone: string;
    schoolNumber?: string;
    email: string;
    password?: string;
  }
) {
  const email = input.email.trim().toLowerCase();
  if (!email || !input.name.trim()) return;

  const password = input.password && input.password.length >= 6 ? input.password : generateStrongPassword();

  const { data: createdUser } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: input.name.trim() },
  });

  let userId = createdUser?.user?.id ?? null;
  if (!userId) {
    const { data: list } = await admin.auth.admin.listUsers();
    userId = list?.users?.find((u) => u.email?.toLowerCase() === email)?.id ?? null;
    if (userId && input.password && input.password.length >= 6) {
      await admin.auth.admin.updateUserById(userId, { password: input.password, email_confirm: true });
    }
  }

  if (!userId) return;

  const { data: prof } = await admin
    .from('profiles')
    .upsert(
      {
        user_id: userId,
        role_type: 'school',
        full_name: input.name.trim(),
        email,
        phone: input.phone.trim() || null,
        address: input.address.trim() || null,
        status: 'active',
      },
      { onConflict: 'user_id' }
    )
    .select('id')
    .single();

  await admin.from('schools').upsert(
    {
      user_id: userId,
      profile_id: prof?.id ?? null,
      name: input.name.trim(),
      address: input.address.trim() || '—',
      head_name: input.headName.trim() || '—',
      contact_person: input.headName.trim() || '—',
      phone: input.phone.trim() || '—',
      school_number: input.schoolNumber?.trim() || null,
      email,
      status: 'approved',
      reviewed_by: reviewerProfileId,
      reviewed_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );
}

export async function createDirectSchoolAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  if (!ctx || !admin) return;

  await upsertDirectSchoolRecord(admin, ctx.profile.id, {
    name: String(formData.get('name') ?? ''),
    address: String(formData.get('address') ?? ''),
    headName: String(formData.get('head_name') ?? ''),
    phone: String(formData.get('phone') ?? ''),
    schoolNumber: String(formData.get('school_number') ?? ''),
    email: String(formData.get('email') ?? ''),
    password: String(formData.get('password') ?? ''),
  });

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: 'create_direct_school',
    targetTable: 'schools',
    newData: { email: String(formData.get('email') ?? '') },
  });

  revalidatePath('/admin/programs');
}

function pickSchoolField(row: Record<string, unknown>, keys: string[]): string {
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

export async function importSchoolsCsvAction(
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
    for (const row of rows) {
      const name = pickSchoolField(row, ['school_name', 'name']);
      const email = pickSchoolField(row, ['gmail', 'email', 'e_mail']);
      if (!name || !email) continue;

      await upsertDirectSchoolRecord(admin, ctx.profile.id, {
        name,
        address: pickSchoolField(row, ['school_address', 'address']),
        headName: pickSchoolField(row, ['head_of_school', 'head_name', 'head']),
        phone: pickSchoolField(row, ['phone_number', 'phone', 'mobile_number']),
        schoolNumber: pickSchoolField(row, ['school_number', 'school_no']),
        email,
        password: pickSchoolField(row, ['password']),
      });
      imported++;
    }

    await writeAuditLog({
      actorUserId: ctx.user.id,
      actorProfileId: ctx.profile.id,
      action: 'import_schools_csv',
      targetTable: 'schools',
      newData: { imported },
    });

    revalidatePath('/admin/programs');
    return imported > 0
      ? { success: `Successfully imported ${imported} school(s).` }
      : { error: 'No valid rows found. Ensure "School Name" and "Gmail" columns exist.' };
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Failed to parse CSV/Excel file.' };
  }
}


export async function archiveSchoolAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  if (!ctx || !admin) return;

  const schoolId = String(formData.get('school_id') ?? '');
  if (!schoolId) return;

  await admin
    .from('schools')
    .update({
      is_archived: true,
      archived_at: new Date().toISOString(),
    })
    .eq('id', schoolId);

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: 'archive_school',
    targetTable: 'schools',
    targetId: schoolId,
  });

  revalidatePath('/admin/schools');
  revalidatePath('/admin/programs');
  revalidatePath('/school');
}

export async function restoreSchoolAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  if (!ctx || !admin) return;

  const schoolId = String(formData.get('school_id') ?? '');
  if (!schoolId) return;

  await admin
    .from('schools')
    .update({
      is_archived: false,
      archived_at: null,
    })
    .eq('id', schoolId);

  await writeAuditLog({
    actorUserId: ctx.user.id,
    actorProfileId: ctx.profile.id,
    action: 'restore_school',
    targetTable: 'schools',
    targetId: schoolId,
  });

  revalidatePath('/admin/schools');
  revalidatePath('/admin/programs');
  revalidatePath('/school');
}

export async function permanentDeleteSchoolAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  if (!ctx || !admin) return;

  const schoolId = String(formData.get('school_id') ?? '');
  if (!schoolId) return;

  const [{ count: reqCount }, { count: stuCount }, { count: payCount }] = await Promise.all([
    admin.from('school_program_requests').select('id', { count: 'exact', head: true }).eq('school_id', schoolId),
    admin.from('program_students').select('id', { count: 'exact', head: true }).eq('school_id', schoolId),
    admin.from('payments').select('id', { count: 'exact', head: true }).eq('school_id', schoolId),
  ]);

  if ((reqCount ?? 0) === 0 && (stuCount ?? 0) === 0 && (payCount ?? 0) === 0) {
    await admin.from('schools').delete().eq('id', schoolId);
    await writeAuditLog({
      actorUserId: ctx.user.id,
      actorProfileId: ctx.profile.id,
      action: 'permanent_delete_school',
      targetTable: 'schools',
      targetId: schoolId,
    });
  }

  revalidatePath('/admin/schools');
  revalidatePath('/admin/programs');
}
