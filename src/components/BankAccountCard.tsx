import { Landmark } from 'lucide-react';

export function BankAccountCard({ compact = false }: { compact?: boolean }) {
  return (
    <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-slate-800">
      <div className="flex items-center gap-2 font-bold text-[var(--brand-green)]">
        <Landmark className="h-4 w-4 shrink-0" />
        <span>Official Committee Bank Account Details</span>
      </div>
      <div className={`mt-2 grid gap-1 ${compact ? '' : 'sm:grid-cols-3 sm:gap-3'}`}>
        <p>
          <span className="text-slate-500">Bank Name:</span>{' '}
          <strong className="text-slate-900">Moniepoint</strong>
        </p>
        <p className={compact ? '' : 'sm:col-span-2'}>
          <span className="text-slate-500">Account Name:</span>{' '}
          <strong className="text-slate-900">
            Kadaure youth committee for Qur’anic Recitation and Development Concept
          </strong>
        </p>
        <p>
          <span className="text-slate-500">Account Number:</span>{' '}
          <strong className="font-mono text-sm text-[var(--brand-navy)]">9121638807</strong>
        </p>
      </div>
    </div>
  );
}
