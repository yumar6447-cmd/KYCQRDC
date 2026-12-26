'use server';

import { revalidatePath } from 'next/cache';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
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
    const pwErr = validateStrongPassword(newPassword);
    if (pwErr) return { error: pwErr };
  }

  const admin = createAdminClient();

  let photoUrl: string | null = existing.photo_url;
  if (photoFile && photoFile.size > 0) {
    if (!ALLOWED_MIME.includes(photoFile.type)) {
      return { error: 'Picture must be a JPEG, PNG, or WebP image.' };
    }
    if (photoFile.size > MAX_PHOTO_BYTES) {
      return { error: 'Picture size must be 2 MB or less.' };
    }

    const storageClient = admin ?? supabase;
    const ext = photoFile.type.split('/')[1] ?? 'jpg';
    const path = `profiles/${user.id}-${Date.now()}.${ext}`;
    const { error: upErr } = await storageClient.storage
      .from('member-photos')
      .upload(path, photoFile, { contentType: photoFile.type, upsert: true });

    if (upErr) {
      return { error: `Could not upload picture: ${upErr.message}` };
    }
    const { data: pub } = storageClient.storage.from('member-photos').getPublicUrl(path);
    photoUrl = pub.publicUrl;
  }

  // Update Auth email / password if changed
  if (email !== user.email?.toLowerCase() || newPassword) {
    if (admin) {
      const { error: authErr } = await admin.auth.admin.updateUserById(user.id, {
        ...(email !== user.email?.toLowerCase() ? { email, email_confirm: true } : {}),
        ...(newPassword ? { password: newPassword } : {}),
      });
      if (authErr) {
        return { error: `Could not update login credentials: ${authErr.message}` };
      }
    } else {
      const { error: authErr } = await supabase.auth.updateUser({
        ...(email !== user.email?.toLowerCase() ? { email } : {}),
        ...(newPassword ? { password: newPassword } : {}),
      });
      if (authErr) {
        return { error: `Could not update login credentials: ${authErr.message}` };
      }
    }
  }

  const updatePayload: Record<string, unknown> = {
    full_name: fullName,
    email,
    phone: phone || null,
    gender: gender || null,
    blood_group: bloodGroup || null,
    dob: dob || null,
    address: address || null,
    photo_url: photoUrl,
  };

  const writeClient = admin ?? supabase;
  const { error: profErr } = await writeClient
    .from('profiles')
    .update(updatePayload)
    .eq('id', existing.id);

  if (profErr) {
    return { error: `Could not save profile: ${profErr.message}` };
  }

  await writeAuditLog({
    actorUserId: user.id,
    actorProfileId: existing.id,
    action: 'update_own_profile',
    targetTable: 'profiles',
    targetId: existing.id,
  });

  revalidatePath('/member');
  revalidatePath('/member/profile');
  revalidatePath('/executive');
  revalidatePath('/executive/profile');

  return {
    success: newPassword
      ? 'Profile and login password updated successfully.'
      : 'Profile updated successfully.',
  };
}
