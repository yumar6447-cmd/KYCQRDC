import { PublicPageShell } from '@/components/PublicPageShell';
import { getPublishedNews } from '@/lib/data/public';
import { Newspaper } from 'lucide-react';

async function NewsList() {
  const posts = await getPublishedNews();

  if (posts.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-600">
        No news or announcements published yet.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {posts.map((post) => (
        <article key={post.id} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Newspaper className="h-4 w-4 text-[var(--brand-green)]" />
            <span>{post.published_at ? new Date(post.published_at).toLocaleDateString() : 'Announcement'}</span>
          </div>
          <h2 className="mt-2 text-xl font-bold text-slate-900">{post.title_en}</h2>
          <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{post.body_en}</p>
        </article>
      ))}
    </div>
  );
}

export default function NewsPage() {
  return (
    <PublicPageShell>
      {({ dict }) => (
        <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 space-y-6">
          <h1 className="text-3xl font-extrabold text-slate-900">{dict.nav.news}</h1>
          <NewsList />
        </div>
      )}
    </PublicPageShell>
  );
}
