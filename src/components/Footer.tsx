import Link from 'next/link';
import type { Dictionary } from '@/lib/i18n/dictionaries';

export function Footer({ dict }: { dict: Dictionary }) {
  return (
    <footer className="mt-auto border-t border-slate-200 bg-[var(--surface-muted)] text-slate-700">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="grid gap-6 md:grid-cols-3">
          <div>
            <p className="font-bold text-[var(--brand-green)]">{dict.orgShort}</p>
            <p className="mt-1 text-sm text-slate-600">{dict.orgFull}</p>
            <p className="mt-2 text-xs text-slate-500">{dict.address}</p>
          </div>
          <div className="flex flex-col gap-1.5 text-sm">
            <span className="font-semibold text-slate-900">Portals</span>
            <Link href="/apply" className="hover:text-[var(--brand-green)]">
              {dict.nav.apply}
            </Link>
            <Link href="/school-register" className="hover:text-[var(--brand-green)]">
              {dict.nav.schoolRegister}
            </Link>
            <Link href="/login" className="hover:text-[var(--brand-green)]">
              {dict.nav.login}
            </Link>
          </div>
          <div className="text-xs text-slate-500 space-y-1.5">
            <p className="font-semibold text-slate-800">Governance & Data Protection</p>
            <p>Bye-Law Effective Date: 29/08/2025</p>
            <p>Data handled in line with the Nigeria Data Protection Act 2023 (NDPA 2023).</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
