'use server';

import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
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
    studentCount: number;
    programTitle?: string;
  };
}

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
  const password = String(formData.get('password') ?? '');
  const count = Number(formData.get('student_count_estimate') ?? 0);
  const programId = String(formData.get('program_id') ?? '').trim();

  if (!name || !address || !headName || !contactPerson || !phone || !email || !password) {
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
  const { data: schoolRow, error } = await supabase
    .from('schools')
    .insert({
      name,
      address,
      head_name: headName,
      contact_person: contactPerson,
      phone,
      email,
      student_count_estimate: Number.isFinite(count) ? count : 0,
      status: 'pending',
    })
    .select('id')
    .single();

  if (error || !schoolRow) {
    return { error: 'Could not submit school registration. Please try again.' };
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
    const { data: prog } = await supabase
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
      studentCount: Number.isFinite(count) ? count : 0,
      programTitle,
    },
  };
}
