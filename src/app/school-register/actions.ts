'use server';

import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/email/resend';

export interface SchoolRegState {
  success?: string;
  error?: string;
  credentials?: {
    schoolName: string;
    email: string;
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
  const count = Number(formData.get('student_count_estimate') ?? 0);
  const password = String(formData.get('password') ?? '');
  const confirmPassword = String(formData.get('confirm_password') ?? '');

  if (!name || !address || !headName || !contactPerson || !phone || !email || !password) {
    return { error: 'Please complete all required school registration fields and set a password.' };
  }

  if (password.length < 8) {
    return { error: 'Password must be at least 8 characters long.' };
  }

  if (password !== confirmPassword) {
    return { error: 'Passwords do not match.' };
  }

  if (!isSupabaseConfigured()) {
    return { error: 'Database is not configured yet.' };
  }

  const admin = createAdminClient();
  let schoolId: string | null = null;

  if (admin) {
    const { data: schoolRow, error } = await admin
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
      return { error: `Could not submit school registration: ${error?.message ?? 'Unknown error'}` };
    }
    schoolId = schoolRow.id;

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
        .eq('id', schoolId);
    }
  } else {
    // Public anon insert (must not chain .select() due to RLS SELECT restriction on unauthenticated users)
    const supabase = await createClient();
    const { error } = await supabase.from('schools').insert({
      name,
      address,
      head_name: headName,
      contact_person: contactPerson,
      phone,
      email,
      student_count_estimate: Number.isFinite(count) ? count : 0,
      status: 'pending',
    });

    if (error) {
      return { error: `Could not submit school registration: ${error.message}` };
    }
  }

  await sendEmail({
    to: email,
    subject: 'KYCQRDC School Registration Received (Pending Review)',
    html: `<p>Assalamu Alaikum,</p><p>The registration for <strong>${name}</strong> has been received and is pending committee approval. You will receive an email once reviewed.</p>`,
  });

  return {
    success: 'School registration submitted and pending Admin approval.',
    credentials: { schoolName: name, email },
  };
}
