'use server';

import { revalidatePath } from 'next/cache';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { uploadToBucket } from '@/lib/supabase/storage';
import { writeAuditLog } from '@/lib/auth/audit';

export async function createNewsPostAction(formData: FormData) {
  if (!isSupabaseConfigured()) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const titleEn = String(formData.get('title_en') ?? '').trim();
  const bodyEn = String(formData.get('body_en') ?? '').trim();
  const isPublished = formData.get('is_published') === 'on';
  const sendEmail = formData.get('send_email_alert') === 'on';
  const sendInApp = formData.get('send_in_app_alert') === 'on';

  if (!titleEn || !bodyEn) return;

  const slug =
    titleEn
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') +
    '-' +
    Date.now().toString(36);

  const { data: profile } = await supabase
    .from('profiles')
    .select('id')
    .eq('user_id', user.id)
    .maybeSingle();

  const { data: inserted } = await supabase
    .from('news_posts')
    .insert({
      slug,
      title_en: titleEn,
      body_en: bodyEn,
      is_published: isPublished,
      send_email_alert: sendEmail,
      send_in_app_alert: sendInApp,
      published_at: isPublished ? new Date().toISOString() : null,
      author_id: profile?.id ?? null,
    })
    .select('id')
    .single();

  if (inserted) {
    await writeAuditLog({
      actorUserId: user.id,
      actorProfileId: profile?.id ?? null,
      action: 'create_news_post',
      targetTable: 'news_posts',
      targetId: inserted.id,
    });
  }

  revalidatePath('/news');
  revalidatePath('/admin/cms');
}

export async function createMediaAlbumAction(formData: FormData) {
  if (!isSupabaseConfigured()) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const titleEn = String(formData.get('title_en') ?? '').trim();
  const description = String(formData.get('description') ?? '').trim();
  const isPublished = formData.get('is_published') === 'on';

  if (!titleEn) return;

  const { data: profile } = await supabase
    .from('profiles')
    .select('id')
    .eq('user_id', user.id)
    .maybeSingle();

  await supabase.from('media_albums').insert({
    title_en: titleEn,
    description: description || null,
    is_published: isPublished,
    created_by: profile?.id ?? null,
  });

  revalidatePath('/media');
  revalidatePath('/admin/cms');
}

export async function addMediaItemAction(formData: FormData) {
  if (!isSupabaseConfigured()) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const albumId = String(formData.get('album_id') ?? '');
  const mediaType = String(formData.get('media_type') ?? 'image');
  const title = String(formData.get('title') ?? '').trim();
  let url = String(formData.get('url') ?? '').trim();
  const mediaFile = formData.get('media_file') as File | null;
  const hasChildren = formData.get('has_children') === 'on';
  const consentVerified = formData.get('guardian_consent_verified') === 'on';
  const wantPublish = formData.get('is_published') === 'on';

  if (!albumId) return;

  if (mediaFile && mediaFile.size > 0) {
    const ext = mediaFile.name.split('.').pop() ?? 'jpg';
    const path = `albums/${albumId}/${Date.now()}.${ext}`;
    const { publicUrl } = await uploadToBucket({
      bucket: 'media',
      path,
      file: mediaFile,
      fallbackClient: supabase,
    });
    if (publicUrl) {
      url = publicUrl;
    }
  }

  if (!url) return;

  // Enforce child consent before publishing
  const isPublished = wantPublish && (!hasChildren || consentVerified);

  const { data: profile } = await supabase
    .from('profiles')
    .select('id')
    .eq('user_id', user.id)
    .maybeSingle();

  await supabase.from('media_items').insert({
    album_id: albumId,
    media_type: mediaType,
    title: title || null,
    url,
    has_children: hasChildren,
    guardian_consent_verified: consentVerified,
    is_published: isPublished,
    uploaded_by: profile?.id ?? null,
  });

  revalidatePath('/media');
  revalidatePath('/admin/cms');
}

export async function updateSiteContentAction(formData: FormData) {
  if (!isSupabaseConfigured()) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, role_type')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!profile || profile.role_type !== 'super_admin') return;

  const entries = [
    { key: 'site_hero_title', text: String(formData.get('hero_title') ?? '').trim(), desc: 'Home / Dashboard Hero Title' },
    { key: 'site_hero_subtitle', text: String(formData.get('hero_subtitle') ?? '').trim(), desc: 'Home / Dashboard Hero Subtitle' },
    { key: 'site_about_intro', text: String(formData.get('about_intro') ?? '').trim(), desc: 'About Page Intro' },
    { key: 'site_login_title', text: String(formData.get('login_title') ?? '').trim(), desc: 'Login Page Title' },
    { key: 'site_login_subtitle', text: String(formData.get('login_subtitle') ?? '').trim(), desc: 'Login Page Subtitle' },
  ];

  for (const item of entries) {
    if (!item.text) continue;
    await supabase.from('system_settings').upsert(
      {
        key: item.key,
        value: { text: item.text },
        category: 'branding',
        description: item.desc,
        is_public: true,
        updated_by: profile.id,
      },
      { onConflict: 'key' }
    );
  }

  revalidatePath('/');
  revalidatePath('/about');
  revalidatePath('/login');
  revalidatePath('/admin/cms');
}

export async function updateAgreementNoteAction(formData: FormData) {
  if (!isSupabaseConfigured()) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, role_type')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!profile || profile.role_type !== 'super_admin') return;

  const key = String(formData.get('agreement_key') ?? '');
  const title = String(formData.get('title') ?? '').trim();
  const body = String(formData.get('body') ?? '').trim();
  if (!['member_agreement', 'school_agreement'].includes(key) || !title || !body) return;

  const { data: current } = await supabase
    .from('system_settings')
    .select('value')
    .eq('key', key)
    .maybeSingle();
  const currentVer = String((current?.value as { version?: string } | undefined)?.version ?? 'v1');
  const num = Number.parseInt(currentVer.replace(/[^0-9]/g, ''), 10) || 1;
  const nextVersion = `v${num + 1}`;

  await supabase.from('system_settings').upsert(
    {
      key,
      value: { version: nextVersion, title, body },
      category: 'rules',
      description: `${key} (${nextVersion})`,
      is_public: true,
      updated_by: profile.id,
    },
    { onConflict: 'key' }
  );

  revalidatePath('/apply');
  revalidatePath('/school-register');
  revalidatePath('/admin/cms');
}

export async function updateRegistrationControlsAction(formData: FormData) {
  if (!isSupabaseConfigured()) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, role_type')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!profile || profile.role_type !== 'super_admin') return;

  const memberOpen = formData.get('member_open') === 'on';
  const schoolOpen = formData.get('school_open') === 'on';
  const memberLimitRaw = String(formData.get('member_limit') ?? '').trim();
  const schoolLimitRaw = String(formData.get('school_limit') ?? '').trim();

  await supabase.from('system_settings').upsert(
    {
      key: 'registration_controls',
      value: {
        member_open: memberOpen,
        member_limit: memberLimitRaw ? Math.max(Number(memberLimitRaw), 1) : null,
        school_open: schoolOpen,
        school_limit: schoolLimitRaw ? Math.max(Number(schoolLimitRaw), 1) : null,
      },
      category: 'rules',
      description: 'Open/close and maximum capacity limits for Member and School registration',
      is_public: true,
      updated_by: profile.id,
    },
    { onConflict: 'key' }
  );

  revalidatePath('/apply');
  revalidatePath('/school-register');
  revalidatePath('/admin/cms');
}

export async function updateHomeListsAction(formData: FormData) {
  if (!isSupabaseConfigured()) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, role_type')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!profile || profile.role_type !== 'super_admin') return;

  const objectivesRaw = String(formData.get('objectives_lines') ?? '');
  const activitiesRaw = String(formData.get('activities_lines') ?? '');

  const objectives = objectivesRaw
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  const activities = activitiesRaw
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  await Promise.all([
    supabase.from('system_settings').upsert(
      {
        key: 'site_objectives',
        value: { items: objectives },
        category: 'branding',
        description: 'Our Core Objectives list on Home page',
        is_public: true,
        updated_by: profile.id,
      },
      { onConflict: 'key' }
    ),
    supabase.from('system_settings').upsert(
      {
        key: 'site_activities',
        value: { items: activities },
        category: 'branding',
        description: 'Key Activities & Programs list on Home page',
        is_public: true,
        updated_by: profile.id,
      },
      { onConflict: 'key' }
    ),
  ]);

  revalidatePath('/');
  revalidatePath('/admin/cms');
}


export async function updateNewsPostAction(formData: FormData) {
  if (!isSupabaseConfigured()) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, role_type')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!profile || profile.role_type !== 'super_admin') return;

  const postId = String(formData.get('post_id') ?? '');
  const titleEn = String(formData.get('title_en') ?? '').trim();
  const bodyEn = String(formData.get('body_en') ?? '').trim();
  if (!postId || !titleEn || !bodyEn) return;

  await supabase
    .from('news_posts')
    .update({ title_en: titleEn, body_en: bodyEn })
    .eq('id', postId);

  revalidatePath('/news');
  revalidatePath('/admin/cms');
}

export async function togglePublishNewsPostAction(formData: FormData) {
  if (!isSupabaseConfigured()) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { data: profile } = await supabase
    .from('profiles')
    .select('role_type')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!profile || profile.role_type !== 'super_admin') return;

  const postId = String(formData.get('post_id') ?? '');
  const publish = String(formData.get('publish') ?? '') === 'true';
  if (!postId) return;

  await supabase
    .from('news_posts')
    .update({
      is_published: publish,
      published_at: publish ? new Date().toISOString() : null,
    })
    .eq('id', postId);

  revalidatePath('/news');
  revalidatePath('/admin/cms');
}

export async function archiveNewsPostAction(formData: FormData) {
  if (!isSupabaseConfigured()) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { data: profile } = await supabase
    .from('profiles')
    .select('role_type')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!profile || profile.role_type !== 'super_admin') return;

  const postId = String(formData.get('post_id') ?? '');
  if (!postId) return;

  await supabase
    .from('news_posts')
    .update({
      is_archived: true,
      is_published: false,
      archived_at: new Date().toISOString(),
    })
    .eq('id', postId);

  revalidatePath('/news');
  revalidatePath('/admin/cms');
}

export async function restoreNewsPostAction(formData: FormData) {
  if (!isSupabaseConfigured()) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { data: profile } = await supabase
    .from('profiles')
    .select('role_type')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!profile || profile.role_type !== 'super_admin') return;

  const postId = String(formData.get('post_id') ?? '');
  if (!postId) return;

  await supabase
    .from('news_posts')
    .update({
      is_archived: false,
      archived_at: null,
    })
    .eq('id', postId);

  revalidatePath('/news');
  revalidatePath('/admin/cms');
}

export async function permanentDeleteNewsPostAction(formData: FormData) {
  if (!isSupabaseConfigured()) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { data: profile } = await supabase
    .from('profiles')
    .select('role_type')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!profile || profile.role_type !== 'super_admin') return;

  const postId = String(formData.get('post_id') ?? '');
  if (!postId) return;

  await supabase.from('news_posts').delete().eq('id', postId);

  revalidatePath('/news');
  revalidatePath('/admin/cms');
}
