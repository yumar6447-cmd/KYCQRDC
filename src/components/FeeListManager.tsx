'use client';

import { useMemo, useState } from 'react';
import { Search, CheckSquare, Square, Trash2, Edit3 } from 'lucide-react';

export interface FeeChargeRow {
  id: string;
  memberName: string;
  charge_type: string;
  description: string;
  amount: number;
  status: string;
}

export function FeeListManager({
  charges,
  bulkUpdateAction,
  bulkRemoveAction,
}: {
  charges: FeeChargeRow[];
  bulkUpdateAction: (formData: FormData) => Promise<void>;
  bulkRemoveAction: (formData: FormData) => Promise<void>;
}) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return charges.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.description.toLowerCase().includes(q) ||
        c.memberName.toLowerCase().includes(q) ||
        c.charge_type.toLowerCase().includes(q)
      );
    });
  }, [charges, query, statusFilter]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  function toggleOne(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-slate-900">
          Fee List (Projects, Programs, Penalties &amp; Other Fees)
        </h3>
        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-[var(--brand-green)]">
          {selectedIds.length} selected
        </span>
      </div>

      {/* Search & Status Filter */}
      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[160px]">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by member, fee name, or type..."
            className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs focus:border-[var(--brand-green)] focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
        >
          <option value="all">All Status</option>
          <option value="unpaid">Unpaid</option>
          <option value="partial">Partial</option>
          <option value="paid">Paid</option>
          <option value="waived">Waived</option>
        </select>
        <button
          type="button"
          onClick={() =>
            setSelectedIds((prev) =>
              Array.from(new Set([...prev, ...filtered.map((f) => f.id)]))
            )
          }
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800"
        >
          Select All
        </button>
        <button
          type="button"
          onClick={() => setSelectedIds([])}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600"
        >
          Clear
        </button>
      </div>

      {/* Bulk Edit / Remove Bar (when 1 or more selected) */}
      {selectedIds.length > 0 && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 space-y-2.5 text-xs">
          <p className="font-bold text-[var(--brand-green)] flex items-center gap-1.5">
            <Edit3 className="h-3.5 w-3.5" />
            <span>Edit or Remove {selectedIds.length} Selected Fee(s)</span>
          </p>
          <form action={bulkUpdateAction} className="grid gap-2 sm:grid-cols-4">
            {selectedIds.map((id) => (
              <input key={id} type="hidden" name="charge_ids" value={id} />
            ))}
            <input
              name="description"
              placeholder="New Description (optional)"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 sm:col-span-2"
            />
            <input
              name="amount"
              type="number"
              min={0}
              placeholder="New Amount (optional)"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
            />
            <select name="status" className="rounded-lg border border-slate-300 bg-white px-2 py-1.5">
              <option value="">Keep Status</option>
              <option value="unpaid">Unpaid</option>
              <option value="partial">Partial</option>
              <option value="paid">Paid</option>
              <option value="waived">Waived</option>
            </select>
            <div className="sm:col-span-4 flex flex-wrap gap-2">
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-3 py-1.5 font-semibold text-white hover:bg-slate-800"
              >
                Save Changes to Selected
              </button>
            </div>
          </form>
          <form action={bulkRemoveAction}>
            {selectedIds.map((id) => (
              <input key={id} type="hidden" name="charge_ids" value={id} />
            ))}
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand-red)] px-3 py-1.5 font-semibold text-white hover:opacity-90"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Remove Selected ({selectedIds.length})</span>
            </button>
          </form>
        </div>
      )}

      {/* Fee Rows */}
      <div className="max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 text-xs">
        {filtered.map((c) => {
          const checked = selectedSet.has(c.id);
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => toggleOne(c.id)}
              className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors ${
                checked ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                {checked ? (
                  <CheckSquare className="h-4 w-4 shrink-0 text-[var(--brand-green)]" />
                ) : (
                  <Square className="h-4 w-4 shrink-0 text-slate-300" />
                )}
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-slate-900">{c.description}</span>
                  <span className="block text-[11px] text-slate-500">
                    {c.memberName} · {c.charge_type.replace('_', ' ')}
                  </span>
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block font-bold text-slate-900">₦{Number(c.amount).toLocaleString()}</span>
                <span
                  className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ${
                    c.status === 'paid'
                      ? 'bg-emerald-100 text-emerald-800'
                      : c.status === 'waived'
                      ? 'bg-slate-100 text-slate-600'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {c.status}
                </span>
              </span>
            </button>
          );
        })}
        {filtered.length === 0 && (
          <p className="px-3 py-4 text-center text-slate-500">No fees match your filter.</p>
        )}
      </div>
    </div>
  );
}
