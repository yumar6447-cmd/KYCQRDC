import { connection } from 'next/server';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';

export async function getActiveExecutives() {
  if (!isSupabaseConfigured()) return [];
  await connection();
  const supabase = await createClient();
  const { data } = await supabase
    .from('roles_and_offices')
    .select(`
      id, slug, name_en, name_ha, name_ar, duties_en, sort_order,
      office_tenures (
        id, term_number, start_date, end_date, appointment, is_active,
        profiles ( id, full_name, photo_url )
      )
    `)
    .eq('is_active', true)
    .order('sort_order', { ascending: true });

  return data ?? [];
}

export async function getPublishedPrograms() {
  if (!isSupabaseConfigured()) return [];
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('programs')
    .select('*, venues ( name, address )')
    .eq('is_published', true)
    .order('start_date', { ascending: true });

  if (error || !data) return [];
  return data.filter((p) => !p.is_archived);
}

export async function getPublishedNews(limit = 20) {
  if (!isSupabaseConfigured()) return [];
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('news_posts')
    .select('*')
    .eq('is_published', true)
    .order('published_at', { ascending: false })
    .limit(limit);

  if (error || !data) return [];
  return data.filter((n) => !n.is_archived);
}

export async function getPublishedMediaAlbums() {
  if (!isSupabaseConfigured()) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from('media_albums')
    .select(`
      *,
      programs ( title_en ),
      media_items ( id, media_type, title, url, has_children, guardian_consent_verified, is_published )
    `)
    .eq('is_published', true)
    .order('created_at', { ascending: false });

  return data ?? [];
}

export async function getByeLawVersions() {
  if (!isSupabaseConfigured()) {
    return [
      {
        id: 'default-2025',
        version_label: '2025 Edition',
        effective_date: '2025-08-29',
        content_en:
          'Kadaure Youth Committee for Qur’anic Recitation and Development Concept (KYCQRDC) Bye-Law — Effective 29 August 2025.',
        content_ha: null,
        content_ar: null,
        pdf_url: null,
        is_current: true,
      },
    ];
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from('bye_law_versions')
    .select('*')
    .order('effective_date', { ascending: false });

  return data ?? [];
}

export async function getSiteContentOverrides(): Promise<Record<string, string>> {
  if (!isSupabaseConfigured()) return {};
  await connection();
  const supabase = await createClient();
  const { data } = await supabase
    .from('system_settings')
    .select('key, value')
    .in('key', [
      'site_hero_title',
      'site_hero_subtitle',
      'site_about_intro',
      'site_login_title',
      'site_login_subtitle',
    ]);

  const map: Record<string, string> = {};
  for (const row of data ?? []) {
    const txt = (row.value as { text?: string } | null)?.text;
    if (txt) map[row.key] = txt;
  }
  return map;
}

export async function getHomeListOverrides(): Promise<{
  objectives?: string[];
  activities?: string[];
}> {
  if (!isSupabaseConfigured()) return {};
  await connection();
  const supabase = await createClient();
  const { data } = await supabase
    .from('system_settings')
    .select('key, value')
    .in('key', ['site_objectives', 'site_activities']);

  const objItems = (data?.find((r) => r.key === 'site_objectives')?.value as { items?: string[] } | undefined)?.items;
  const actItems = (data?.find((r) => r.key === 'site_activities')?.value as { items?: string[] } | undefined)?.items;
  return {
    objectives: Array.isArray(objItems) && objItems.length > 0 ? objItems : undefined,
    activities: Array.isArray(actItems) && actItems.length > 0 ? actItems : undefined,
  };
}
