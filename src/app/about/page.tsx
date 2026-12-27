import { PublicPageShell } from '@/components/PublicPageShell';
import { getSiteContentOverrides } from '@/lib/data/public';
import { MapPin, Target, BookOpen } from 'lucide-react';

async function AboutIntro({ fallback }: { fallback: string }) {
  const overrides = await getSiteContentOverrides();
  return <p className="text-lg font-medium text-[var(--brand-green)]">{overrides.site_about_intro || fallback}</p>;
}

export default function AboutPage() {
  return (
    <PublicPageShell>
      {({ dict }) => (
        <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 space-y-8">
          <div className="space-y-3">
            <h1 className="text-3xl font-extrabold text-slate-900">{dict.nav.about}</h1>
            <AboutIntro fallback={dict.orgFull} />
            <p className="inline-flex items-center gap-2 text-sm text-slate-600">
              <MapPin className="h-4 w-4 text-[var(--brand-red)]" />
              <span>{dict.address}</span>
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex items-center gap-2 text-[var(--brand-green)]">
                <Target className="h-5 w-5" />
                <h2 className="text-lg font-bold text-slate-900">{dict.objectives.title}</h2>
              </div>
              <ul className="mt-4 space-y-3 text-sm text-slate-700">
                {dict.objectives.items.map((item, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--brand-red)]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex items-center gap-2 text-[var(--brand-green)]">
                <BookOpen className="h-5 w-5" />
                <h2 className="text-lg font-bold text-slate-900">{dict.activities.title}</h2>
              </div>
              <ul className="mt-4 space-y-2 text-sm text-slate-700">
                {dict.activities.list.map((item) => (
                  <li key={item} className="rounded-lg bg-emerald-50/70 px-3 py-2 font-medium text-[var(--brand-green)]">
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      )}
    </PublicPageShell>
  );
}
