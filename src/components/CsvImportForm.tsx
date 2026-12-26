'use client';

import { useActionState } from 'react';

export interface CsvImportState {
  success?: string;
  error?: string;
}

const initialState: CsvImportState = {};

export function CsvImportForm({
  action,
  buttonLabel,
}: {
  action: (prev: CsvImportState, formData: FormData) => Promise<CsvImportState>;
  buttonLabel: string;
}) {
  const [state, dispatch, pending] = useActionState(action, initialState);

  return (
    <form action={dispatch} className="space-y-2.5 pt-2">
      <input
        name="csv_file"
        type="file"
        accept=".csv,.xlsx,.xls"
        required
        className="block w-full text-xs text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:font-semibold file:text-slate-700"
      />
      {state.success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          {state.success}
        </div>
      )}
      {state.error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {state.error}
        </div>
      )}
      <button
        type="submit"
        disabled={pending}
        className="rounded-xl bg-[var(--brand-navy)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60"
      >
        {pending ? 'Importing...' : buttonLabel}
      </button>
    </form>
  );
}
