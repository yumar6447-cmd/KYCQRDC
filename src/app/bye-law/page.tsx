import { PublicPageShell } from '@/components/PublicPageShell';
import { getByeLawVersions } from '@/lib/data/public';
import { Scale } from 'lucide-react';

async function ByeLawContent() {
  const versions = await getByeLawVersions();
  const current = versions.find((v) => v.is_current) ?? versions[0];
  const past = versions.filter((v) => v.id !== current?.id);

  return (
    <div className="space-y-8">
      {current && (
        <section className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2">
              <Scale className="h-5 w-5 text-[var(--brand-green)]" />
              <h2 className="text-xl font-bold text-slate-900">{current.version_label}</h2>
            </div>
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-[var(--brand-green)]">
              Effective Date: {current.effective_date}
            </span>
          </div>
          <div className="mt-4 whitespace-pre-line text-sm leading-relaxed text-slate-700">
            {current.content_en}
          </div>
        </section>
      )}

      {past.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-base font-bold text-slate-900">Past Bye-Law Versions</h3>
          <div className="space-y-2">
            {past.map((v) => (
              <div key={v.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
                <p className="font-semibold text-slate-800">
                  {v.version_label} — Effective {v.effective_date}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default function ByeLawPage() {
  return (
    <PublicPageShell>
      {({ dict }) => (
        <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 space-y-6">
          <h1 className="text-3xl font-extrabold text-slate-900">{dict.nav.byeLaw}</h1>
          <ByeLawContent />
        </div>
      )}
    </PublicPageShell>
  );
}
