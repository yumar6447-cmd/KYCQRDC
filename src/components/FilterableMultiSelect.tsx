'use client';

import { useMemo, useState } from 'react';
import { Search, CheckSquare, Square } from 'lucide-react';

export interface SelectableItem {
  id: string;
  label: string;
  meta?: string;
}

export function FilterableMultiSelect({
  items,
  inputName,
  label,
  placeholder = 'Filter items...',
}: {
  items: SelectableItem[];
  inputName: string;
  label: string;
  placeholder?: string;
}) {
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) => i.label.toLowerCase().includes(q) || (i.meta ?? '').toLowerCase().includes(q)
    );
  }, [items, query]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  function toggleOne(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className="font-bold text-slate-800">{label}</span>
        <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
          {selectedIds.length} selected
        </span>
      </div>

      <div className="flex gap-1.5">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={placeholder}
            className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-2.5 py-1.5 text-xs focus:border-[var(--brand-green)] focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() =>
            setSelectedIds((prev) =>
              Array.from(new Set([...prev, ...filtered.map((f) => f.id)]))
            )
          }
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800"
        >
          All
        </button>
        <button
          type="button"
          onClick={() => setSelectedIds([])}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600"
        >
          Clear
        </button>
      </div>

      <div className="max-h-28 overflow-y-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
        {filtered.map((item) => {
          const checked = selectedSet.has(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => toggleOne(item.id)}
              className={`flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs ${
                checked ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                {checked ? (
                  <CheckSquare className="h-3.5 w-3.5 shrink-0 text-[var(--brand-green)]" />
                ) : (
                  <Square className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                )}
                <span className="truncate font-medium text-slate-800">{item.label}</span>
              </span>
              {item.meta && <span className="shrink-0 text-[10px] text-slate-500">{item.meta}</span>}
            </button>
          );
        })}
        {filtered.length === 0 && (
          <p className="px-3 py-2 text-xs text-slate-400">No matching items.</p>
        )}
      </div>

      {selectedIds.map((id) => (
        <input key={id} type="hidden" name={inputName} value={id} />
      ))}
    </div>
  );
}
