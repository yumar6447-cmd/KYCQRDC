'use server';

import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { generateStrongPassword } from '@/lib/auth/password';
import { sendEmail, buildApplicationReceivedEmail } from '@/lib/email/resend';

export interface ApplyState {
  success?: string;
  error?: string;
  credentials?: {
    email: string;
    password: string;
  };
}

const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];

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

export async function submitMemberApplicationAction(
  _prev: ApplyState,
  formData: FormData
): Promise<ApplyState> {
  const fullName = String(formData.get('full_name') ?? '').trim();
  const phone = String(formData.get('phone') ?? '').trim();
  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  const address = String(formData.get('address') ?? '').trim();
  const dob = String(formData.get('dob') ?? '').trim();
  const gender = String(formData.get('gender') ?? '').trim();
  const reason = String(formData.get('reason_for_joining') ?? '').trim();
  const guardianName = String(formData.get('guardian_name') ?? '').trim();
  const guardianPhone = String(formData.get('guardian_phone') ?? '').trim();
  const guardianConsent = formData.get('guardian_consent') === 'on';
  const photoFile = formData.get('photo') as File | null;

  if (!fullName || !phone || !email || !address || !dob || !gender || !reason) {
    return { error: 'Please complete all required application fields.' };
  }

  const age = calculateAge(dob);
  const isUnder18 = age < 18;

  if (isUnder18 && (!guardianName || !guardianPhone || !guardianConsent)) {
    return {
      error:
        'Applicants under 18 must provide parent/guardian name, contact phone, and guardian consent.',
    };
  }

  if (!isSupabaseConfigured()) {
    return { error: 'Database is not configured yet.' };
  }

  let photoUrl: string | null = null;
  if (photoFile && photoFile.size > 0) {
    if (!ALLOWED_MIME.includes(photoFile.type)) {
      return { error: 'Photo must be a JPEG, PNG, or WebP image.' };
    }
    if (photoFile.size > MAX_PHOTO_BYTES) {
      return { error: 'Photo size must be 2 MB or less.' };
    }

    const admin = createAdminClient();
    if (admin) {
      const ext = photoFile.type.split('/')[1] ?? 'jpg';
      const path = `applications/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error: uploadErr } = await admin.storage
        .from('member-photos')
        .upload(path, photoFile, { contentType: photoFile.type, upsert: false });

      if (!uploadErr) {
        const { data: pub } = admin.storage.from('member-photos').getPublicUrl(path);
        photoUrl = pub.publicUrl;
      }
    }
  }

  const supabase = await createClient();
  const { error: insertErr } = await supabase.from('member_applications').insert({
    full_name: fullName,
    photo_url: photoUrl,
    phone,
    email,
    address,
    dob,
    gender,
    reason_for_joining: reason,
    is_under_18: isUnder18,
    guardian_name: isUnder18 ? guardianName : null,
    guardian_phone: isUnder18 ? guardianPhone : null,
    guardian_consent: isUnder18 ? guardianConsent : false,
    status: 'pending',
  });

  if (insertErr) {
    return { error: 'Could not submit application. Please check your details and try again.' };
  }

  let generatedPassword: string | null = null;
  const admin = createAdminClient();
  if (admin) {
    generatedPassword = generateStrongPassword();
    const { data: createdUser } = await admin.auth.admin.createUser({
      email,
      password: generatedPassword,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });

    if (createdUser?.user?.id) {
      await admin.from('profiles').upsert(
        {
          user_id: createdUser.user.id,
          role_type: 'member',
          full_name: fullName,
          photo_url: photoUrl,
          phone,
          email,
          address,
          dob,
          gender,
          is_under_18: isUnder18,
          guardian_name: isUnder18 ? guardianName : null,
          guardian_contact: isUnder18 ? guardianPhone : null,
          status: 'pending',
        },
        { onConflict: 'user_id' }
      );
    } else {
      generatedPassword = null;
    }
  }

  const mail = buildApplicationReceivedEmail(fullName);
  await sendEmail({ to: email, subject: mail.subject, html: mail.html });

  return {
    success:
      'Your application has been submitted and is pending Admin approval. A confirmation email has been sent.',
    credentials: generatedPassword ? { email, password: generatedPassword } : undefined,
  };
}
