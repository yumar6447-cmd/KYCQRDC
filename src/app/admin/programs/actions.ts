'use server';

import { revalidatePath } from 'next/cache';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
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
          status: 'approved',
          reviewed_by: ctx.profile.id,
          reviewed_at: new Date().toISOString(),
        })
        .eq('id', schoolId);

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
        html: `<p>Assalamu Alaikum,</p><p><strong>${school.name}</strong> has been approved! Set your school portal password here: <a href="${setupLink}">Set Password</a>.</p><p>Registration Fee: ₦5,000 · Annual Fee: ₦2,000 · Program Discount: 30%.</p>`,
      });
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

  await ctx.supabase.from('programs').insert({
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

  revalidatePath('/admin/programs');
  revalidatePath('/programs');
  revalidatePath('/school-register');
}

export async function removeProgramAction(formData: FormData) {
  const ctx = await requireSuperAdmin();
  if (!ctx) return;

  const programId = String(formData.get('program_id') ?? '');
  if (!programId) return;

  await ctx.supabase.from('programs').delete().eq('id', programId);

  revalidatePath('/admin/programs');
  revalidatePath('/programs');
  revalidatePath('/school-register');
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
  const judgeName = String(formData.get('judge_name') ?? '').trim();
  const score = Number(formData.get('score') ?? 0);
  const rank = Number(formData.get('rank') ?? 0);
  const publish = formData.get('is_published') === 'on';

  if (!programId || !studentId) return;

  const certCode = publish ? `CERT-${Date.now().toString(36).toUpperCase()}` : null;

  await ctx.supabase.from('competition_scores').upsert(
    {
      program_id: programId,
      student_id: studentId,
      judge_name: judgeName || null,
      score,
      rank: rank > 0 ? rank : null,
      is_published: publish,
      certificate_code: certCode,
    },
    { onConflict: 'program_id,student_id' }
  );

  revalidatePath('/admin/programs');
  revalidatePath('/school');
}
