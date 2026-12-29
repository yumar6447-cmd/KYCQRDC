'use server';

import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { uploadToBucket } from '@/lib/supabase/storage';
import { verifyAgreementToken } from '@/lib/auth/agreement';
import { checkSchoolRegistrationAvailability } from '@/lib/registration/controls';
import { sendEmail } from '@/lib/email/resend';

export interface SchoolRegState {
  success?: string;
  error?: string;
  details?: {
    registrationRef: string;
    name: string;
    nameAr?: string;
    schoolType: string;
    establishedYear: string;
    address: string;
    area: string;
    lga: string;
    phone: string;
    email: string;
    teachersCount: number;
    studentCount: number;
    headName: string;
    contactPerson: string;
    totalFee: number;
    amountPaid: number;
    balance: number;
    programTitle?: string;
  };
}

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const ALLOWED_RECEIPT_MIME = ['image/jpeg', 'image/png'];

export async function submitSchoolRegistrationAction(
  _prev: SchoolRegState,
  formData: FormData
): Promise<SchoolRegState> {
  if (!isSupabaseConfigured()) {
    return { error: 'Database is not configured yet.' };
  }

  const availability = await checkSchoolRegistrationAvailability();
  if (!availability.allowed) {
    return { error: availability.reason ?? 'School registration is currently closed.' };
  }

  const agreementToken = String(formData.get('agreement_token') ?? '');
  const verifiedAgreement = verifyAgreementToken(agreementToken, 'school');
  if (!verifiedAgreement.valid) {
    return { error: 'You must read and accept the School Agreement before submitting.' };
  }

  const name = String(formData.get('name') ?? '').trim();
  const nameAr = String(formData.get('name_ar') ?? '').trim();
  const rawSchoolType = String(formData.get('school_type') ?? '').trim();
  const schoolTypeOther = String(formData.get('school_type_other') ?? '').trim();
  const schoolType = rawSchoolType === 'Other' ? (schoolTypeOther ? `Other: ${schoolTypeOther}` : '') : rawSchoolType;
  const establishedYear = String(formData.get('established_year') ?? '').trim();
  const address = String(formData.get('address') ?? '').trim();
  const area = String(formData.get('area') ?? '').trim();
  const lga = String(formData.get('lga') ?? '').trim();
  const phone = String(formData.get('phone') ?? '').trim();
  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  const teachersCount = Number(formData.get('teachers_count') ?? 0);
  const studentCount = Number(formData.get('student_count_estimate') ?? 0);

  const headName = String(formData.get('head_name') ?? '').trim();
  const headPhone = String(formData.get('head_phone') ?? '').trim();
  const headEmail = String(formData.get('head_email') ?? '').trim().toLowerCase();

  const contactPerson = String(formData.get('contact_person') ?? '').trim();
  const contactPosition = String(formData.get('contact_position') ?? '').trim();
  const contactPhone = String(formData.get('contact_phone') ?? '').trim();
  const contactWhatsapp = String(formData.get('contact_whatsapp') ?? '').trim();
  const contactEmail = String(formData.get('contact_email') ?? '').trim().toLowerCase();

  const programId = String(formData.get('program_id') ?? '').trim();
  const paymentMethod = String(formData.get('payment_method') ?? '').trim();
  const paymentDate = String(formData.get('payment_date') ?? '').trim();
  const paymentAmount = Number(formData.get('payment_amount') ?? 0);
  const rulesAgreed = formData.get('rules_agreed') === 'on';
  const representativeName = String(formData.get('representative_name') ?? '').trim();
  const agreementDate = String(formData.get('agreement_date') ?? '').trim();

  const logoFile = formData.get('logo') as File | null;
  const receiptFile = formData.get('receipt_file') as File | null;

  if (
    !name ||
    !schoolType ||
    !address ||
    !area ||
    !lga ||
    !phone ||
    !email ||
    !headName ||
    !headPhone ||
    !headEmail ||
    !contactPerson ||
    !contactPosition ||
    !contactPhone ||
    !contactEmail
  ) {
    return { error: 'Please complete all required School, Head of School, and Contact Person fields.' };
  }

  if (!rulesAgreed || !representativeName || !agreementDate) {
    return {
      error: 'You must agree to follow the committee rules and enter the representative name and date.',
    };
  }

  if (!isSupabaseConfigured()) {
    return { error: 'Database is not configured yet.' };
  }

  const supabase = await createClient();
  const db = createAdminClient() ?? supabase;

  let logoUrl: string | null = null;
  if (logoFile && logoFile.size > 0 && logoFile.size <= MAX_FILE_BYTES) {
    const ext = logoFile.name.split('.').pop() ?? 'png';
    const { publicUrl } = await uploadToBucket({
      bucket: 'member-photos',
      path: `school-logos/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`,
      file: logoFile,
      fallbackClient: supabase,
    });
    logoUrl = publicUrl ?? null;
  }

  let receiptUrl: string | null = null;
  if (receiptFile && receiptFile.size > 0) {
    if (!ALLOWED_RECEIPT_MIME.includes(receiptFile.type)) {
      return { error: 'Registration receipt must be a JPEG or PNG image.' };
    }
    if (receiptFile.size > MAX_FILE_BYTES) {
      return { error: 'Registration receipt must be 2 MB or less.' };
    }
    const ext = receiptFile.type === 'image/png' ? 'png' : 'jpg';
    const { publicUrl, error: upErr } = await uploadToBucket({
      bucket: 'receipts',
      path: `school-registrations/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`,
      file: receiptFile,
      fallbackClient: supabase,
    });
    if (upErr) {
      return { error: `Receipt upload failed: ${upErr}` };
    }
    receiptUrl = publicUrl ?? null;
  }

  // Read configurable default fees
  const { data: feeSettings } = await db
    .from('system_settings')
    .select('key, value')
    .in('key', ['fee_school_program_default', 'fee_school_student_default']);

  const programFeeDefault = Number(
    (feeSettings?.find((s) => s.key === 'fee_school_program_default')?.value as { amount?: number } | undefined)?.amount ?? 5000
  );
  const studentFeeDefault = Number(
    (feeSettings?.find((s) => s.key === 'fee_school_student_default')?.value as { amount?: number } | undefined)?.amount ?? 2000
  );

  const totalFee = (programId ? programFeeDefault : 0) + Math.max(studentCount, 0) * studentFeeDefault;
  const amountPaid = Math.max(paymentAmount, 0);
  const balance = Math.max(totalFee - amountPaid, 0);

  const registrationRef = `SCH-REF-${new Date().getFullYear()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;

  const { data: schoolRow, error } = await db
    .from('schools')
    .insert({
      registration_ref: registrationRef,
      name,
      name_ar: nameAr || null,
      logo_url: logoUrl,
      school_type: schoolType,
      established_date: establishedYear ? `${establishedYear}-01-01` : null,
      address,
      area,
      lga,
      phone,
      email,
      teachers_count: Number.isFinite(teachersCount) ? teachersCount : 0,
      student_count_estimate: Number.isFinite(studentCount) ? studentCount : 0,
      head_name: headName,
      head_phone: headPhone,
      head_email: headEmail,
      contact_person: contactPerson,
      contact_position: contactPosition,
      contact_whatsapp: contactWhatsapp || null,
      contact_email: contactEmail,
      payment_method: paymentMethod || null,
      payment_date: paymentDate || null,
      payment_amount: amountPaid,
      payment_receipt_url: receiptUrl,
      rules_agreed: rulesAgreed,
      representative_name: representativeName,
      agreement_date: agreementDate,
      agreement_accepted: true,
      agreement_name: representativeName,
      agreement_version: verifiedAgreement.version,
      agreement_accepted_at: verifiedAgreement.acceptedAt,
      status: 'pending',
    })
    .select('id')
    .single();

  if (error || !schoolRow) {
    return { error: `Could not submit school registration: ${error?.message ?? 'Unknown error'}` };
  }

  let programTitle: string | undefined;
  if (programId) {
    await db.from('school_program_requests').upsert(
      {
        school_id: schoolRow.id,
        program_id: programId,
        status: 'requested',
      },
      { onConflict: 'school_id,program_id' }
    );
    const { data: prog } = await db.from('programs').select('title_en').eq('id', programId).maybeSingle();
    programTitle = prog?.title_en;
  }

  await sendEmail({
    to: email,
    subject: `KYCQRDC School Registration Pending Approval (${registrationRef})`,
    html: `<p>Assalamu Alaikum,</p><p>Your registration for <strong>${name}</strong> is pending Super Admin approval.</p><p><strong>Reference Number:</strong> ${registrationRef}</p><p>Once Super Admin verifies your details and payment, you will receive an approval email with your School ID and a secure link to create your password.</p>`,
  });

  return {
    success: `Your registration is pending Super Admin approval. Reference Number: ${registrationRef}. A confirmation email has been sent to ${email}.`,
    details: {
      registrationRef,
      name,
      nameAr: nameAr || undefined,
      schoolType,
      establishedYear,
      address,
      area,
      lga,
      phone,
      email,
      teachersCount: Number.isFinite(teachersCount) ? teachersCount : 0,
      studentCount: Number.isFinite(studentCount) ? studentCount : 0,
      headName,
      contactPerson,
      totalFee,
      amountPaid,
      balance,
      programTitle,
    },
  };
}
