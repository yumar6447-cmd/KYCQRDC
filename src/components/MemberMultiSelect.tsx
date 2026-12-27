'use client';

import { useMemo, useState } from 'react';
import { Search, Users, CheckSquare, Square } from 'lucide-react';

export interface SelectableMember {
  id: string;
  full_name: string;
  membership_no?: string | null;
  gender?: string | null;
}

export function MemberMultiSelect({
  members,
  inputName = 'member_ids',
  label = 'Select Members',
}: {
  members: SelectableMember[];
  inputName?: string;
  label?: string;
}) {
  const [query, setQuery] = useState('');
  const [genderFilter, setGenderFilter] = useState<'all' | 'male' | 'female'>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return members.filter((m) => {
      if (genderFilter !== 'all' && (m.gender ?? '').toLowerCase() !== genderFilter) {
        return false;
      }
      if (!q) return true;
      return (
        m.full_name.toLowerCase().includes(q) ||
        (m.membership_no ?? '').toLowerCase().includes(q)
      );
    });
  }, [members, query, genderFilter]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  function toggleOne(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function selectByGender(target: 'all' | 'male' | 'female') {
    const matching = members
      .filter((m) => target === 'all' || (m.gender ?? '').toLowerCase() === target)
      .map((m) => m.id);
    setSelectedIds((prev) => Array.from(new Set([...prev, ...matching])));
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
          <Users className="h-3.5 w-3.5 text-[var(--brand-green)]" />
          <span>{label}</span>
        </span>
        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-[var(--brand-green)]">
          {selectedIds.length} selected
        </span>
      </div>

      <div className="relative">
        <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter by name or ID..."
          className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs focus:border-[var(--brand-green)] focus:outline-none"
        />
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        <span className="text-slate-500 font-medium mr-1">View:</span>
        {(['all', 'male', 'female'] as const).map((g) => (
          <button
            key={g}
            type="button"
            onClick={() => setGenderFilter(g)}
            className={`rounded-md px-2 py-0.5 font-semibold capitalize transition-colors ${
              genderFilter === g
                ? 'bg-[var(--brand-green)] text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
          >
            {g}
          </button>
        ))}

        <span className="mx-1 text-slate-300">|</span>

        <button
          type="button"
          onClick={() => selectByGender('male')}
          className="rounded-md bg-blue-50 border border-blue-200 px-2 py-0.5 font-semibold text-blue-800 hover:bg-blue-100"
        >
          + All Male
        </button>
        <button
          type="button"
          onClick={() => selectByGender('female')}
          className="rounded-md bg-pink-50 border border-pink-200 px-2 py-0.5 font-semibold text-pink-800 hover:bg-pink-100"
        >
          + All Female
        </button>
        <button
          type="button"
          onClick={() => selectByGender('all')}
          className="rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 font-semibold text-emerald-800 hover:bg-emerald-100"
        >
          + All
        </button>
        <button
          type="button"
          onClick={() => setSelectedIds([])}
          className="rounded-md bg-white border border-slate-200 px-2 py-0.5 font-semibold text-slate-600 hover:bg-slate-100"
        >
          Clear
        </button>
      </div>

      <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
        {filtered.map((m) => {
          const checked = selectedSet.has(m.id);
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => toggleOne(m.id)}
              className={`flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs transition-colors ${
                checked ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                {checked ? (
                  <CheckSquare className="h-3.5 w-3.5 shrink-0 text-[var(--brand-green)]" />
                ) : (
                  <Square className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                )}
                <span className="truncate font-medium text-slate-800">{m.full_name}</span>
              </span>
              <span className="shrink-0 text-[10px] uppercase text-slate-500">
                {m.gender ?? '—'} {m.membership_no ? `· ${m.membership_no}` : ''}
              </span>
            </button>
          );
        })}
        {filtered.length === 0 && (
          <p className="px-3 py-2 text-xs text-slate-400">No members match your filter.</p>
        )}
      </div>

      {selectedIds.map((id) => (
        <input key={id} type="hidden" name={inputName} value={id} />
      ))}
    </div>
  );
}
