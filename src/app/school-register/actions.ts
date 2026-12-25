'use server';

import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { sendEmail } from '@/lib/email/resend';

export interface SchoolRegState {
  success?: string;
  error?: string;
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

  if (!name || !address || !headName || !contactPerson || !phone || !email) {
    return { error: 'Please complete all required school registration fields.' };
  }

  if (!isSupabaseConfigured()) {
    return { error: 'Database is not configured yet.' };
  }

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
    return { error: 'Could not submit school registration. Please try again.' };
  }

  await sendEmail({
    to: email,
    subject: 'KYCQRDC School Registration Received (Pending Review)',
    html: `<p>Assalamu Alaikum,</p><p>The registration for <strong>${name}</strong> has been received and is pending committee approval. You will receive an email once reviewed.</p>`,
  });

  return {
    success: 'School registration submitted and pending approval. A confirmation email has been sent.',
  };
}
