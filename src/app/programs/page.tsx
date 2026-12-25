import { PublicPageShell } from '@/components/PublicPageShell';
import { getPublishedPrograms } from '@/lib/data/public';
import { Calendar, MapPin } from 'lucide-react';

async function ProgramsList() {
  const programs = await getPublishedPrograms();

  if (programs.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-600">
        No published programs or projects yet. Check back soon for upcoming Matayassara, Musabaqa, Muhadara, and Musaffa events.
      </div>
    );
  }

  return (
    <div className="grid gap-5 md:grid-cols-2">
      {programs.map((prog) => {
        const venue = prog.venues as { name?: string } | null;
        return (
          <article key={prog.id} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <span className="inline-block rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold uppercase text-[var(--brand-green)]">
              {prog.program_type.replace('_', ' ')}
            </span>
            <h2 className="mt-2 text-lg font-bold text-slate-900">{prog.title_en}</h2>
            {prog.description && <p className="mt-2 text-sm text-slate-600">{prog.description}</p>}
            <div className="mt-4 space-y-1.5 text-xs text-slate-500">
              {venue?.name && (
                <p className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-[var(--brand-red)]" />
                  <span>{venue.name}</span>
                </p>
              )}
              {prog.start_date && (
                <p className="flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-[var(--brand-green)]" />
                  <span>
                    {prog.start_date}
                    {prog.registration_deadline ? ` · Reg. deadline: ${prog.registration_deadline}` : ''}
                  </span>
                </p>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}

export default function ProgramsPage() {
  return (
    <PublicPageShell>
      {({ dict }) => (
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 space-y-6">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-900">{dict.nav.programs}</h1>
            <p className="mt-1 text-sm text-slate-600">
              Registered schools receive a 30% discount on applicable program fees.
            </p>
          </div>
          <ProgramsList />
        </div>
      )}
    </PublicPageShell>
  );
}
