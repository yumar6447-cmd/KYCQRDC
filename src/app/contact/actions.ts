'use server';

import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';

export interface ContactState {
  success?: string;
  error?: string;
}

export async function submitContactAction(
  _prev: ContactState,
  formData: FormData
): Promise<ContactState> {
  const fullName = String(formData.get('full_name') ?? '').trim();
  const email = String(formData.get('email') ?? '').trim();
  const phone = String(formData.get('phone') ?? '').trim();
  const subject = String(formData.get('subject') ?? '').trim();
  const message = String(formData.get('message') ?? '').trim();

  if (!fullName || !email || !subject || !message) {
    return { error: 'Please fill in all required fields.' };
  }

  if (!isSupabaseConfigured()) {
    return { error: 'Database is not configured yet.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.from('contact_messages').insert({
    full_name: fullName,
    email,
    phone: phone || null,
    subject,
    message,
  });

  if (error) {
    return { error: 'Could not send your message. Please try again.' };
  }

  return { success: 'Your message has been received. The committee will respond shortly.' };
}
