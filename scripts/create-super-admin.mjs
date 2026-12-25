import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = process.env.SUPER_ADMIN_EMAIL;
const password = process.env.SUPER_ADMIN_PASSWORD;
const fullName = process.env.SUPER_ADMIN_NAME ?? 'Super Admin';

if (!url || !serviceKey) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.');
  process.exit(1);
}

if (!email || !password) {
  console.error('Missing SUPER_ADMIN_EMAIL or SUPER_ADMIN_PASSWORD in environment.');
  process.exit(1);
}

const admin = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const { data: listData, error: listErr } = await admin.auth.admin.listUsers();
if (listErr) {
  console.error('Failed to list users:', listErr.message);
  process.exit(1);
}

const existing = listData.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
let userId = existing?.id;

if (existing) {
  const { error: updErr } = await admin.auth.admin.updateUserById(existing.id, {
    password,
    email_confirm: true,
  });
  if (updErr) {
    console.error('Failed to update user password:', updErr.message);
    process.exit(1);
  }
  console.log('Updated existing Super Admin auth user.');
} else {
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (createErr || !created.user) {
    console.error('Failed to create user:', createErr?.message ?? 'Unknown error');
    process.exit(1);
  }
  userId = created.user.id;
  console.log('Created Super Admin auth user.');
}

const { error: profErr } = await admin.from('profiles').upsert(
  {
    user_id: userId,
    role_type: 'super_admin',
    full_name: fullName,
    email: email.toLowerCase(),
    status: 'active',
    joined_at: new Date().toISOString(),
  },
  { onConflict: 'user_id' }
);

if (profErr) {
  console.error('Failed to upsert Super Admin profile:', profErr.message);
  process.exit(1);
}

console.log('Super Admin profile is active. Sign in at /login and complete 2FA setup at /admin/security.');
