import { PublicPageShell } from '@/components/PublicPageShell';
import { getActiveExecutives } from '@/lib/data/public';
import { UserCheck } from 'lucide-react';

async function ExecutivesList() {
  const offices = await getActiveExecutives();

  if (offices.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-600">
        Executive offices and current office holders will appear here once configured in Supabase.
      </div>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {offices.map((office) => {
        const activeTenure = Array.isArray(office.office_tenures)
          ? office.office_tenures.find((t: { is_active: boolean }) => t.is_active)
          : null;
        const holder = activeTenure?.profiles as { full_name?: string } | null | undefined;

        return (
          <div key={office.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-start justify-between gap-2">
              <h2 className="font-bold text-slate-900">{office.name_en}</h2>
              <UserCheck className="h-4 w-4 shrink-0 text-[var(--brand-green)]" />
            </div>
            <p className="mt-1 text-xs text-slate-500">{office.duties_en}</p>
            <div className="mt-4 border-t border-slate-100 pt-3 text-sm">
              <span className="text-slate-500">Current Officer: </span>
              <span className="font-semibold text-slate-800">
                {holder?.full_name ?? 'Vacant / Pending Assignment'}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function ExecutivesPage() {
  return (
    <PublicPageShell>
      {({ dict }) => (
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 space-y-6">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-900">{dict.nav.executives}</h1>
            <p className="mt-1 text-sm text-slate-600">
              Committee offices serve a 2-year tenure (maximum two consecutive terms).
            </p>
          </div>
          <ExecutivesList />
        </div>
      )}
    </PublicPageShell>
  );
}
