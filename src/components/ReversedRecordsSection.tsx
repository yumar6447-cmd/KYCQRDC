'use client';

import { useMemo, useState } from 'react';
import { ArchiveRestore, Eye, EyeOff, Search, Trash2 } from 'lucide-react';
import {
  archiveReversedPaymentsAction,
  restoreReversedPaymentAction,
} from '@/app/admin/accounts/actions';

export interface ReversedPaymentRow {
  id: string;
  payerName: string;
  receipt_no: string;
  amount: number;
  method: string;
  reversal_reason: string | null;
  created_at: string;
  is_archived_by_admin: boolean;
}

export function ReversedRecordsSection({ payments }: { payments: ReversedPaymentRow[] }) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showArchive, setShowArchive] = useState(false);
  const [query, setQuery] = useState('');
  const [dateFilter, setDateFilter] = useState('');

  const activeReversed = useMemo(
    () =>
      payments.filter((p) => {
        if (p.is_archived_by_admin) return false;
        if (dateFilter && p.created_at.slice(0, 10) !== dateFilter) return false;
        if (!query.trim()) return true;
        const q = query.trim().toLowerCase();
        return (
          p.payerName.toLowerCase().includes(q) ||
          p.receipt_no.toLowerCase().includes(q) ||
          (p.reversal_reason ?? '').toLowerCase().includes(q)
        );
      }),
    [payments, query, dateFilter]
  );

  const archivedReversed = useMemo(
    () => payments.filter((p) => p.is_archived_by_admin),
    [payments]
  );

  function toggleOne(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function selectAllVisible() {
    setSelectedIds(activeReversed.map((p) => p.id));
  }

  return (
    <div className="space-y-4 border-t border-slate-100 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Reversed Records ({activeReversed.length})
          </h3>
          <p className="text-[11px] text-slate-500">
            Remove reversed records from all portals into the hidden Super Admin archive without changing any balance.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowArchive((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
        >
          {showArchive ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          <span>Hidden Archive ({archivedReversed.length})</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <div className="flex flex-1 min-w-[180px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5">
          <Search className="h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search reversed records..."
            className="w-full outline-none"
          />
        </div>
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
        />
        {(query || dateFilter) && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setDateFilter('');
            }}
            className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-700"
          >
            Clear filters
          </button>
        )}
      </div>

      {activeReversed.length > 0 && (
        <form
          action={async (fd) => {
            await archiveReversedPaymentsAction(fd);
            setSelectedIds([]);
          }}
          className="space-y-2"
        >
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={selectAllVisible}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700"
            >
              Select All ({activeReversed.length})
            </button>
            {selectedIds.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700"
                >
                  Clear Selection
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1 font-semibold text-white"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove Selected ({selectedIds.length}) to Archive
                </button>
              </>
            )}
          </div>

          <div className="space-y-1.5 text-xs">
            {activeReversed.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-100 bg-red-50/40 p-2.5"
              >
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    name="payment_ids"
                    value={p.id}
                    checked={selectedIds.includes(p.id)}
                    onChange={() => toggleOne(p.id)}
                  />
                  <span>
                    <strong>{p.payerName}</strong> · #{p.receipt_no} · ₦{p.amount.toLocaleString()}
                    {p.reversal_reason ? ` · Reason: ${p.reversal_reason}` : ''}
                  </span>
                </label>
                <span className="text-[11px] text-slate-500">
                  {new Date(p.created_at).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        </form>
      )}

      {activeReversed.length === 0 && (
        <p className="text-xs text-slate-500">No active reversed records to remove.</p>
      )}

      {/* Hidden Archive with Restore */}
      {showArchive && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs">
          <p className="font-bold text-slate-900">
            Super Admin Hidden Archive — Reversed Records ({archivedReversed.length})
          </p>
          {archivedReversed.map((p) => (
            <div
              key={p.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-2.5"
            >
              <span>
                <strong>{p.payerName}</strong> · #{p.receipt_no} · ₦{p.amount.toLocaleString()}
                {p.reversal_reason ? ` · ${p.reversal_reason}` : ''}
              </span>
              <form action={restoreReversedPaymentAction}>
                <input type="hidden" name="payment_id" value={p.id} />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 font-semibold text-white"
                >
                  <ArchiveRestore className="h-3.5 w-3.5" />
                  Restore
                </button>
              </form>
            </div>
          ))}
          {archivedReversed.length === 0 && (
            <p className="text-slate-500">Archive is empty.</p>
          )}
        </div>
      )}
    </div>
  );
}
