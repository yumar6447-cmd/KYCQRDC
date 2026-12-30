'use server';

import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { uploadToBucket } from '@/lib/supabase/storage';
import { verifyAgreementToken } from '@/lib/auth/agreement';
import { checkMemberRegistrationAvailability } from '@/lib/registration/controls';
import { sendEmail, buildApplicationReceivedEmail } from '@/lib/email/resend';

export interface ApplyState {
  success?: string;
  error?: string;
}

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const ALLOWED_IMAGE_MIME = ['image/jpeg', 'image/png'];

function calculateAge(dobStr: string): number {
  const dob = new Date(dobStr);
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
    age--;
  }
  return age;
}

function resolveOther(value: string, otherText: string): string {
  return value === 'Other' ? (otherText ? `Other: ${otherText}` : '') : value;
}

export async function submitMemberApplicationAction(
  _prev: ApplyState,
  formData: FormData
): Promise<ApplyState> {
  if (!isSupabaseConfigured()) {
    return { error: 'Database is not configured yet.' };
  }

  const availability = await checkMemberRegistrationAvailability();
  if (!availability.allowed) {
    return { error: availability.reason ?? 'Member registration is currently closed.' };
  }

  const agreementToken = String(formData.get('agreement_token') ?? '');
  const verifiedAgreement = verifyAgreementToken(agreementToken, 'member');
  if (!verifiedAgreement.valid) {
    return { error: 'You must read and accept the Member Agreement before submitting.' };
  }

  const fullName = String(formData.get('full_name') ?? '').trim();
  const gender = String(formData.get('gender') ?? '').trim();
  const dob = String(formData.get('dob') ?? '').trim();
  const phone = String(formData.get('phone') ?? '').trim();
  const whatsapp = String(formData.get('whatsapp') ?? '').trim();
  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  const address = String(formData.get('address') ?? '').trim();
  const area = String(formData.get('area') ?? '').trim();
  const lga = String(formData.get('lga') ?? '').trim();

  const occupationOrSchool = resolveOther(
    String(formData.get('occupation_or_school') ?? '').trim(),
    String(formData.get('occupation_or_school_other') ?? '').trim()
  );
  const islamicEducation = String(formData.get('islamic_education') ?? '').trim();
  const westernEducation = String(formData.get('western_education') ?? '').trim();
  const skills = resolveOther(
    String(formData.get('skills') ?? '').trim(),
    String(formData.get('skills_other') ?? '').trim()
  );
  const helpArea = resolveOther(
    String(formData.get('help_area') ?? '').trim(),
    String(formData.get('help_area_other') ?? '').trim()
  );
  const reason = String(formData.get('reason_for_joining') ?? '').trim();

  const nextOfKinName = String(formData.get('next_of_kin_name') ?? '').trim();
  const nextOfKinRelationship = resolveOther(
    String(formData.get('next_of_kin_relationship') ?? '').trim(),
    String(formData.get('next_of_kin_relationship_other') ?? '').trim()
  );
  const nextOfKinPhone = String(formData.get('next_of_kin_phone') ?? '').trim();
  const nextOfKinAddress = String(formData.get('next_of_kin_address') ?? '').trim();

  const guardianName = String(formData.get('guardian_name') ?? '').trim();
  const guardianPhone = String(formData.get('guardian_phone') ?? '').trim();
  const guardianEmail = String(formData.get('guardian_email') ?? '').trim().toLowerCase();
  const guardianConsent = formData.get('guardian_consent') === 'on';

  const declarationAgreed = formData.get('declaration_agreed') === 'on';
  const declarationName = String(formData.get('declaration_name') ?? '').trim();
  const declarationDate = String(formData.get('declaration_date') ?? '').trim();

  const photoFile = formData.get('photo') as File | null;
  const receiptFile = formData.get('receipt_file') as File | null;

  if (
    !fullName ||
    !gender ||
    !dob ||
    !phone ||
    !whatsapp ||
    !email ||
    !address ||
    !area ||
    !lga ||
    !occupationOrSchool ||
    !islamicEducation ||
    !westernEducation ||
    !skills ||
    !helpArea ||
    !reason ||
    !nextOfKinName ||
    !nextOfKinRelationship ||
    !nextOfKinPhone ||
    !nextOfKinAddress ||
    !declarationAgreed ||
    !declarationName ||
    !declarationDate
  ) {
    return { error: 'Please complete all required application fields and the declaration.' };
  }

  const age = calculateAge(dob);
  const isUnder18 = age < 18;
  if (isUnder18 && (!guardianName || !guardianPhone || !guardianConsent)) {
    return {
      error: 'Applicants under 18 must provide parent/guardian name, phone, and guardian consent.',
    };
  }

  const supabase = await createClient();
  const db = createAdminClient() ?? supabase;

  let photoUrl: string | null = null;
  if (photoFile && photoFile.size > 0) {
    if (!ALLOWED_IMAGE_MIME.includes(photoFile.type)) {
      return { error: 'Passport photo must be a JPEG or PNG image.' };
    }
    if (photoFile.size > MAX_FILE_BYTES) {
      return { error: 'Passport photo must be 2 MB or less.' };
    }
    const ext = photoFile.type === 'image/png' ? 'png' : 'jpg';
    const path = `applications/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const uploaded = await uploadToBucket({
      bucket: 'member-photos',
      path,
      file: photoFile,
      fallbackClient: supabase,
    });
    if (uploaded.error) {
      return { error: `Photo upload failed: ${uploaded.error}` };
    }
    photoUrl = uploaded.publicUrl ?? null;
  }

  let receiptUrl: string | null = null;
  if (receiptFile && receiptFile.size > 0) {
    if (!ALLOWED_IMAGE_MIME.includes(receiptFile.type)) {
      return { error: 'Registration receipt must be a JPEG or PNG image.' };
    }
    if (receiptFile.size > MAX_FILE_BYTES) {
      return { error: 'Registration receipt must be 2 MB or less.' };
    }
    const ext = receiptFile.type === 'image/png' ? 'png' : 'jpg';
    const path = `member-reg/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const uploaded = await uploadToBucket({
      bucket: 'receipts',
      path,
      file: receiptFile,
      fallbackClient: supabase,
    });
    if (uploaded.error) {
      return { error: `Receipt upload failed: ${uploaded.error}` };
    }
    receiptUrl = uploaded.publicUrl ?? null;
  }

  const { error: insertErr } = await db.from('member_applications').insert({
    full_name: fullName,
    photo_url: photoUrl,
    phone,
    whatsapp,
    email,
    address,
    area,
    lga,
    dob,
    gender,
    occupation_or_school: occupationOrSchool,
    islamic_education: islamicEducation,
    western_education: westernEducation,
    skills,
    help_area: helpArea,
    reason_for_joining: reason,
    next_of_kin_name: nextOfKinName,
    next_of_kin_relationship: nextOfKinRelationship,
    next_of_kin_phone: nextOfKinPhone,
    next_of_kin_address: nextOfKinAddress,
    is_under_18: isUnder18,
    guardian_name: isUnder18 ? guardianName : null,
    guardian_phone: isUnder18 ? guardianPhone : null,
    guardian_email: isUnder18 && guardianEmail ? guardianEmail : null,
    guardian_consent: isUnder18 ? guardianConsent : false,
    declaration_name: declarationName,
    declaration_date: declarationDate,
    payment_receipt_url: receiptUrl,
    agreement_accepted: true,
    agreement_name: declarationName,
    agreement_version: verifiedAgreement.version,
    agreement_accepted_at: verifiedAgreement.acceptedAt,
    status: 'pending',
  });

  if (insertErr) {
    return { error: 'Could not submit application. Please check your details and try again.' };
  }

  const mail = buildApplicationReceivedEmail(fullName);
  await sendEmail({
    to: email,
    subject: mail.subject,
    html: mail.html,
  });

  return {
    success:
      'Your membership application has been submitted! Once Super Admin approves your application, you will receive an email with your Member ID (e.g. KYCQRDC/MEM/001) and a secure link to create your password.',
  };
}
