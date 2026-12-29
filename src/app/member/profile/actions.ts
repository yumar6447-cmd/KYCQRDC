'use server';

import { revalidatePath } from 'next/cache';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { uploadToBucket } from '@/lib/supabase/storage';
import { validateStrongPassword } from '@/lib/auth/password';
import { writeAuditLog } from '@/lib/auth/audit';

export interface ProfileUpdateState {
  success?: string;
  error?: string;
}

const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];
const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export async function updateProfileAction(
  _prev: ProfileUpdateState,
  formData: FormData
): Promise<ProfileUpdateState> {
  if (!isSupabaseConfigured()) {
    return { error: 'Database is not configured.' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: 'You must be signed in to update your profile.' };
  }

  const { data: existing } = await supabase
    .from('profiles')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!existing) {
    return { error: 'Profile record not found.' };
  }

  const fullName = String(formData.get('full_name') ?? '').trim();
  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  const phone = String(formData.get('phone') ?? '').trim();
  const gender = String(formData.get('gender') ?? '').trim();
  const bloodGroup = String(formData.get('blood_group') ?? '').trim();
  const dob = String(formData.get('dob') ?? '').trim();
  const address = String(formData.get('address') ?? '').trim();
  const newPassword = String(formData.get('new_password') ?? '');
  const confirmPassword = String(formData.get('confirm_password') ?? '');
  const photoFile = formData.get('photo') as File | null;

  if (!fullName || !email) {
    return { error: 'Full name and email are required.' };
  }

  if (gender && !['male', 'female'].includes(gender)) {
    return { error: 'Invalid gender selection.' };
  }

  if (bloodGroup && !BLOOD_GROUPS.includes(bloodGroup)) {
    return { error: 'Invalid blood group selection.' };
  }

  if (newPassword) {
    if (newPassword !== confirmPassword) {
      return { error: 'New password and confirm password do not match.' };
    }
    const pwErr = validateStrongPassword(newPassword);
    if (pwErr) return { error: pwErr };
  }

  let photoUrl: string | null = existing.photo_url;
  if (photoFile && photoFile.size > 0) {
    if (!ALLOWED_MIME.includes(photoFile.type)) {
      return { error: 'Picture must be a JPEG, PNG, or WebP image.' };
    }
    if (photoFile.size > MAX_PHOTO_BYTES) {
      return { error: 'Picture size must be 2 MB or less.' };
    }

    const ext = photoFile.type.split('/')[1] ?? 'jpg';
    const path = `profiles/${user.id}-${Date.now()}.${ext}`;
    const { publicUrl, error: upErr } = await uploadToBucket({
      bucket: 'member-photos',
      path,
      file: photoFile,
      fallbackClient: supabase,
    });

    if (upErr || !publicUrl) {
      return { error: `Could not upload picture: ${upErr ?? 'Upload failed'}` };
    }
    photoUrl = publicUrl;
  }

  const proposedData = {
    full_name: fullName,
    email,
    phone: phone || null,
    gender: gender || null,
    blood_group: bloodGroup || null,
    dob: dob || null,
    address: address || null,
    photo_url: photoUrl,
  };

  // Super Admin edits apply immediately; Member / Executive edits go to Super Admin for approval
  if (existing.role_type === 'super_admin') {
    const admin = createAdminClient();
    if (email !== user.email?.toLowerCase() || newPassword) {
      if (admin) {
        await admin.auth.admin.updateUserById(user.id, {
          ...(email !== user.email?.toLowerCase() ? { email, email_confirm: true } : {}),
          ...(newPassword ? { password: newPassword } : {}),
        });
      }
    }

    const writeClient = admin ?? supabase;
    await writeClient
      .from('profiles')
      .update(proposedData)
      .eq('id', existing.id);

    revalidatePath('/member/profile');
    revalidatePath('/executive/profile');
    return { success: 'Profile updated successfully.' };
  }

  const { error: reqErr } = await supabase.from('profile_edit_requests').insert({
    profile_id: existing.id,
    user_id: user.id,
    proposed_data: proposedData,
    new_password: newPassword || null,
    status: 'pending',
  });

  if (reqErr) {
    return { error: `Could not submit profile edit for approval: ${reqErr.message}` };
  }

  await writeAuditLog({
    actorUserId: user.id,
    actorProfileId: existing.id,
    action: 'submit_profile_edit_request',
    targetTable: 'profile_edit_requests',
    targetId: existing.id,
  });

  revalidatePath('/member/profile');
  revalidatePath('/executive/profile');
  revalidatePath('/admin/members');

  return {
    success: 'Your profile changes have been submitted and are awaiting Super Admin approval.',
  };
}
