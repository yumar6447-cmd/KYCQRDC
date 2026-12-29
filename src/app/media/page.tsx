import { PublicPageShell } from '@/components/PublicPageShell';
import { getPublishedMediaAlbums } from '@/lib/data/public';
import { Image as ImageIcon, Video, Volume2 } from 'lucide-react';

interface MediaItemRow {
  id: string;
  media_type: 'image' | 'video' | 'audio';
  title: string | null;
  url: string;
  has_children: boolean;
  guardian_consent_verified: boolean;
  is_published: boolean;
}

async function MediaAlbumsList() {
  const albums = await getPublishedMediaAlbums();

  if (albums.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-600">
        No media albums published yet.
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {albums.map((album) => {
        const items = ((album.media_items ?? []) as MediaItemRow[]).filter(
          (item) => item.is_published && (!item.has_children || item.guardian_consent_verified)
        );
        const prog = album.programs as { title_en?: string } | null;

        return (
          <section key={album.id} className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-bold text-slate-900">{album.title_en}</h2>
              {prog?.title_en && (
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-[var(--brand-green)]">
                  {prog.title_en}
                </span>
              )}
            </div>
            {album.description && <p className="mt-1 text-sm text-slate-600">{album.description}</p>}

            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((item) => (
                <div key={item.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 mb-2">
                    {item.media_type === 'image' && <ImageIcon className="h-4 w-4 text-[var(--brand-green)]" />}
                    {item.media_type === 'video' && <Video className="h-4 w-4 text-[var(--brand-red)]" />}
                    {item.media_type === 'audio' && <Volume2 className="h-4 w-4 text-[var(--brand-navy)]" />}
                    <span>{item.title ?? item.media_type.toUpperCase()}</span>
                  </div>
                  {item.media_type === 'image' && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.url} alt={item.title ?? 'KYCQRDC Media'} loading="lazy" decoding="async" className="h-40 w-full rounded-lg object-cover" />
                  )}
                  {item.media_type === 'video' && (
                    <video src={item.url} controls preload="metadata" className="h-40 w-full rounded-lg bg-black" />
                  )}
                  {item.media_type === 'audio' && (
                    <audio src={item.url} controls preload="metadata" className="w-full mt-2" />
                  )}
                </div>
              ))}
              {items.length === 0 && (
                <p className="text-xs text-slate-500">No published items in this album yet.</p>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}

export default function MediaPage() {
  return (
    <PublicPageShell>
      {({ dict }) => (
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 space-y-6">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-900">{dict.nav.media}</h1>
            <p className="mt-1 text-sm text-slate-600">
              Pictures, video, and audio organized by program. Guardian consent is verified before publishing any child media.
            </p>
          </div>
          <MediaAlbumsList />
        </div>
      )}
    </PublicPageShell>
  );
}
