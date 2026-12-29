import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { PortalShell } from '@/components/PortalShell';
import { ADMIN_PORTAL_MENU } from '@/lib/navigation/portal-menus';
import { AdminNewsClient, type AdminNewsRow } from '@/components/AdminNewsClient';
import { getAgreementConfig, getRegistrationControls } from '@/lib/registration/controls';
import { getHomeListOverrides } from '@/lib/data/public';
import {
  createNewsPostAction,
  createMediaAlbumAction,
  addMediaItemAction,
  updateSiteContentAction,
  updateAgreementNoteAction,
  updateRegistrationControlsAction,
  updateHomeListsAction,
} from './actions';

async function CmsContent() {
  if (!isSupabaseConfigured()) redirect('/login');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, role_type')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!profile || profile.role_type !== 'super_admin') redirect('/login');

  const [{ data: albums }, { data: news }, { data: messages }, { data: siteSettings }, regControls, memberAg, schoolAg, homeLists] = await Promise.all([
    supabase.from('media_albums').select('id, title_en, is_published').order('created_at', { ascending: false }),
    supabase.from('news_posts').select('id, title_en, body_en, is_published, is_archived, created_at').order('created_at', { ascending: false }),
    supabase.from('contact_messages').select('*').order('created_at', { ascending: false }).limit(10),
    supabase.from('system_settings').select('key, value').in('key', [
      'site_hero_title',
      'site_hero_subtitle',
      'site_about_intro',
      'site_login_title',
      'site_login_subtitle',
    ]),
    getRegistrationControls(),
    getAgreementConfig('member'),
    getAgreementConfig('school'),
    getHomeListOverrides(),
  ]);

  const getSiteText = (key: string) =>
    ((siteSettings ?? []).find((s) => s.key === key)?.value as { text?: string } | undefined)?.text ?? '';

  const newsRows: AdminNewsRow[] = (news ?? []).map((n) => ({
    id: n.id,
    title_en: n.title_en,
    body_en: n.body_en ?? '',
    is_published: Boolean(n.is_published),
    is_archived: Boolean((n as { is_archived?: boolean }).is_archived),
    created_at: n.created_at,
  }));

  return (
    <PortalShell
      title="News, Media & CMS"
      roleBadge="Super Admin"
      userName={profile.full_name}
      menuItems={ADMIN_PORTAL_MENU}
    >
      <div className="mb-4">
        <Link href="/admin" className="text-xs font-semibold text-[var(--brand-green)] hover:underline">
          ← Back to Admin Dashboard
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Publish News */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-bold text-slate-900">Publish News / Announcement</h2>
          <form action={createNewsPostAction} className="mt-4 space-y-3">
            <input
              name="title_en"
              required
              placeholder="Headline (English)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <textarea
              name="body_en"
              required
              rows={3}
              placeholder="Announcement body..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="flex flex-wrap gap-4 text-xs text-slate-700">
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" name="is_published" defaultChecked /> Publish immediately
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" name="send_in_app_alert" defaultChecked /> In-app alert
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" name="send_email_alert" /> Email alert
              </label>
            </div>
            <button
              type="submit"
              className="rounded-xl bg-[var(--brand-green)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-green-dark)]"
            >
              Save News Post
            </button>
          </form>
          <div className="mt-5 border-t border-slate-100 pt-4">
            <AdminNewsClient posts={newsRows} />
          </div>
        </section>

        {/* Media Albums & Child Consent */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-6">
          <div>
            <h2 className="text-base font-bold text-slate-900">Create Media Album</h2>
            <form action={createMediaAlbumAction} className="mt-3 space-y-2.5">
              <input
                name="title_en"
                required
                placeholder="Album title (e.g., Musabaqa 2026)"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                name="description"
                placeholder="Short description (optional)"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
                <input type="checkbox" name="is_published" defaultChecked /> Publish album
              </label>
              <div>
                <button
                  type="submit"
                  className="rounded-xl bg-[var(--brand-green)] px-4 py-2 text-xs font-semibold text-white"
                >
                  Create Album
                </button>
              </div>
            </form>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <h3 className="text-sm font-bold text-slate-900">Add Media Item (Child Consent Enforced)</h3>
            <form action={addMediaItemAction} className="mt-3 space-y-2.5">
              <select name="album_id" required className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option value="">Select Album...</option>
                {(albums ?? []).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title_en}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select name="media_type" className="rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  <option value="image">Image</option>
                  <option value="video">Video</option>
                  <option value="audio">Audio</option>
                </select>
                <input
                  name="title"
                  placeholder="Caption / Title"
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Upload JPG / Image / Video / Audio File
                </label>
                <input
                  name="media_file"
                  type="file"
                  accept="image/jpeg,image/jpg,image/png,image/webp,video/*,audio/*"
                  className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-1.5 file:font-semibold file:text-[var(--brand-green)]"
                />
              </div>
              <input
                name="url"
                placeholder="Or paste Media URL (optional if uploading file)"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <div className="space-y-1 text-xs text-slate-700">
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" name="has_children" /> Contains images or voices of children
                </label>
                <label className="flex items-center gap-1.5 font-semibold text-emerald-800">
                  <input type="checkbox" name="guardian_consent_verified" /> Parent/Guardian consent verified
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" name="is_published" defaultChecked /> Publish item
                </label>
              </div>
              <button
                type="submit"
                className="rounded-xl bg-[var(--brand-navy)] px-4 py-2 text-xs font-semibold text-white"
              >
                Add Media Item
              </button>
            </form>
          </div>
        </section>

        {/* Edit Home / Dashboard, About & Login Page Content */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-2">
          <h2 className="text-base font-bold text-slate-900">Edit Dashboard / Home, About &amp; Login Page Text</h2>
          <form action={updateSiteContentAction} className="mt-3 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Home / Dashboard Hero Title</label>
                <input name="hero_title" defaultValue={getSiteText('site_hero_title')} placeholder="Custom Home Headline..." className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Home / Dashboard Hero Subtitle</label>
                <input name="hero_subtitle" defaultValue={getSiteText('site_hero_subtitle')} placeholder="Custom Home Subtitle..." className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">About Page Introduction</label>
              <textarea name="about_intro" rows={2} defaultValue={getSiteText('site_about_intro')} placeholder="Custom About page text..." className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Login Page Title</label>
                <input name="login_title" defaultValue={getSiteText('site_login_title')} placeholder="KYCQRDC Portal Sign In" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Login Page Subtitle</label>
                <input name="login_subtitle" defaultValue={getSiteText('site_login_subtitle')} placeholder="Select your role and enter your credentials." className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs" />
              </div>
            </div>
            <button type="submit" className="rounded-xl bg-[var(--brand-green)] px-4 py-2 text-xs font-semibold text-white">
              Save Website Content
            </button>
          </form>
        </section>

        {/* Registration Open/Close & Capacity Limits */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Registration Open / Close &amp; Capacity Limits</h2>
          <form action={updateRegistrationControlsAction} className="space-y-4 text-xs">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
              <label className="flex items-center gap-2 font-semibold text-slate-800">
                <input type="checkbox" name="member_open" defaultChecked={regControls.member_open} />
                <span>Open New Member Registration</span>
              </label>
              <div>
                <label className="block text-slate-600 mb-1">Max Member Registrations (leave blank for unlimited)</label>
                <input name="member_limit" type="number" min={1} defaultValue={regControls.member_limit ?? ''} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5" />
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
              <label className="flex items-center gap-2 font-semibold text-slate-800">
                <input type="checkbox" name="school_open" defaultChecked={regControls.school_open} />
                <span>Open School Registration</span>
              </label>
              <div>
                <label className="block text-slate-600 mb-1">Max School Registrations (leave blank for unlimited)</label>
                <input name="school_limit" type="number" min={1} defaultValue={regControls.school_limit ?? ''} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5" />
              </div>
            </div>
            <button type="submit" className="rounded-xl bg-[var(--brand-green)] px-4 py-2 font-semibold text-white">
              Save Registration Controls
            </button>
          </form>
        </section>

        {/* Core Objectives & Key Activities Editor */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Edit Our Core Objectives &amp; Key Activities (One per line)</h2>
          <form action={updateHomeListsAction} className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Our Core Objectives</label>
              <textarea
                name="objectives_lines"
                rows={4}
                defaultValue={(homeLists.objectives ?? []).join('\n')}
                placeholder="Enter one objective per line (leave empty to use default list)..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Key Activities &amp; Programs</label>
              <textarea
                name="activities_lines"
                rows={4}
                defaultValue={(homeLists.activities ?? []).join('\n')}
                placeholder="Enter one activity per line (leave empty to use default list)..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <button type="submit" className="rounded-xl bg-[var(--brand-green)] px-4 py-2 font-semibold text-white">
              Save Objectives &amp; Activities
            </button>
          </form>
        </section>

        {/* Agreement Notes Editor (Creates new version without changing old records) */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-2 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Edit Member &amp; School Agreement Notes (Auto-Versions on Save)</h2>
          <div className="grid gap-4 lg:grid-cols-2">
            <form action={updateAgreementNoteAction} className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5 text-xs">
              <input type="hidden" name="agreement_key" value="member_agreement" />
              <div className="flex justify-between font-bold text-slate-800">
                <span>Member Agreement</span>
                <span className="text-[var(--brand-green)]">Current: {memberAg.version}</span>
              </div>
              <input name="title" required defaultValue={memberAg.title} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold" />
              <textarea name="body" required rows={7} defaultValue={memberAg.body} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2" />
              <button type="submit" className="rounded-lg bg-slate-900 px-4 py-1.5 font-semibold text-white">
                Save New Member Agreement Version
              </button>
            </form>

            <form action={updateAgreementNoteAction} className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5 text-xs">
              <input type="hidden" name="agreement_key" value="school_agreement" />
              <div className="flex justify-between font-bold text-slate-800">
                <span>School Agreement</span>
                <span className="text-[var(--brand-green)]">Current: {schoolAg.version}</span>
              </div>
              <input name="title" required defaultValue={schoolAg.title} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold" />
              <textarea name="body" required rows={7} defaultValue={schoolAg.body} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2" />
              <button type="submit" className="rounded-lg bg-slate-900 px-4 py-1.5 font-semibold text-white">
                Save New School Agreement Version
              </button>
            </form>
          </div>
        </section>

        {/* Contact Inquiries */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-2">
          <h2 className="text-base font-bold text-slate-900">Recent Contact Messages</h2>
          <div className="mt-3 divide-y divide-slate-100">
            {(messages ?? []).map((m) => (
              <div key={m.id} className="py-3 text-xs">
                <p className="font-semibold text-slate-900">
                  {m.subject} — <span className="font-normal text-slate-600">{m.full_name} ({m.email})</span>
                </p>
                <p className="mt-1 text-slate-600">{m.message}</p>
              </div>
            ))}
            {(messages ?? []).length === 0 && (
              <p className="text-xs text-slate-500">No contact inquiries yet.</p>
            )}
          </div>
        </section>
      </div>
    </PortalShell>
  );
}

export default function AdminCmsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <CmsContent />
    </Suspense>
  );
}
