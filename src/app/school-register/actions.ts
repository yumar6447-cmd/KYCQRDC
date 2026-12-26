'use server';

import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { uploadToBucket } from '@/lib/supabase/storage';
import { validateStrongPassword } from '@/lib/auth/password';
import { sendEmail } from '@/lib/email/resend';

export interface SchoolRegState {
  success?: string;
  error?: string;
  credentials?: {
    email: string;
    password: string;
    programRequested?: boolean;
  };
  details?: {
    name: string;
    address: string;
    headName: string;
    contactPerson: string;
    phone: string;
    email: string;
    schoolNumber?: string;
    schoolType?: string;
    establishedDate?: string;
    studentCount: number;
    reasonForJoining: string;
    programTitle?: string;
  };
}

const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];

export async function submitSchoolRegistrationAction(
  _prev: SchoolRegState,
  formData: FormData
): Promise<SchoolRegState> {
  const name = String(formData.get('name') ?? '').trim();
  const address = String(formData.get('address') ?? '').trim();
  const headName = String(formData.get('head_name') ?? '').trim();
  const contactPerson = String(formData.get('contact_person') ?? '').trim();
  const phone = String(formData.get('phone') ?? '').trim();
  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  const schoolNumber = String(formData.get('school_number') ?? '').trim();
  const schoolType = String(formData.get('school_type') ?? '').trim();
  const establishedDate = String(formData.get('established_date') ?? '').trim();
  const reasonForJoining = String(formData.get('reason_for_joining') ?? '').trim();
  const password = String(formData.get('password') ?? '');
  const count = Number(formData.get('student_count_estimate') ?? 0);
  const programId = String(formData.get('program_id') ?? '').trim();
  const logoFile = formData.get('logo') as File | null;

  if (!name || !address || !headName || !contactPerson || !phone || !email || !reasonForJoining || !password) {
    return { error: 'Please complete all required school registration fields and create a password.' };
  }

  const pwError = validateStrongPassword(password);
  if (pwError) {
    return { error: pwError };
  }

  if (!isSupabaseConfigured()) {
    return { error: 'Database is not configured yet.' };
  }

  const supabase = await createClient();

  let logoUrl: string | null = null;
  if (logoFile && logoFile.size > 0) {
    if (!ALLOWED_MIME.includes(logoFile.type)) {
      return { error: 'School logo must be a JPEG, PNG, or WebP image.' };
    }
    if (logoFile.size > MAX_LOGO_BYTES) {
      return { error: 'School logo size must be 2 MB or less.' };
    }

    const ext = logoFile.type.split('/')[1] ?? 'jpg';
    const path = `school-logos/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { publicUrl } = await uploadToBucket({
      bucket: 'member-photos',
      path,
      file: logoFile,
      fallbackClient: supabase,
    });
    logoUrl = publicUrl ?? null;
  }

  const db = createAdminClient() ?? supabase;
  const { data: schoolRow, error } = await db
    .from('schools')
    .insert({
      name,
      address,
      head_name: headName,
      contact_person: contactPerson,
      phone,
      email,
      school_number: schoolNumber || null,
      school_type: schoolType || null,
      established_date: establishedDate || null,
      reason_for_joining: reasonForJoining,
      logo_url: logoUrl,
      student_count_estimate: Number.isFinite(count) ? count : 0,
      status: 'pending',
    })
    .select('id')
    .single();

  if (error || !schoolRow) {
    return { error: `Could not submit school registration: ${error?.message ?? 'Unknown error'}` };
  }

  const admin = createAdminClient();
  if (admin) {
    const { data: createdUser } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: name },
    });

    if (createdUser?.user?.id) {
      const { data: prof } = await admin
        .from('profiles')
        .upsert(
          {
            user_id: createdUser.user.id,
            role_type: 'school',
            full_name: name,
            email,
            phone,
            address,
            photo_url: logoUrl,
            admin_visible_password: password,
            status: 'pending',
          },
          { onConflict: 'user_id' }
        )
        .select('id')
        .single();

      await admin
        .from('schools')
        .update({ user_id: createdUser.user.id, profile_id: prof?.id ?? null })
        .eq('id', schoolRow.id);
    }

    if (programId) {
      await admin.from('school_program_requests').upsert(
        {
          school_id: schoolRow.id,
          program_id: programId,
          status: 'requested',
        },
        { onConflict: 'school_id,program_id' }
      );
    }
  }

  await sendEmail({
    to: email,
    subject: 'KYCQRDC School Registration Received (Pending Review)',
    html: `<p>Assalamu Alaikum,</p><p>The registration for <strong>${name}</strong> has been received and is pending committee approval. You will receive an email once reviewed.</p>`,
  });

  let programTitle: string | undefined;
  if (programId) {
    const { data: prog } = await db
      .from('programs')
      .select('title_en')
      .eq('id', programId)
      .maybeSingle();
    programTitle = prog?.title_en;
  }

  return {
    success: 'School registration submitted and pending Admin approval. A confirmation email has been sent.',
    credentials: {
      email,
      password,
      programRequested: Boolean(programId),
    },
    details: {
      name,
      address,
      headName,
      contactPerson,
      phone,
      email,
      schoolNumber: schoolNumber || undefined,
      schoolType: schoolType || undefined,
      establishedDate: establishedDate || undefined,
      studentCount: Number.isFinite(count) ? count : 0,
      reasonForJoining,
      programTitle,
    },
  };
}
