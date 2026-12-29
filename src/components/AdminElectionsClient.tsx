'use client';

import { useMemo, useState } from 'react';
import { ArchiveRestore, Eye, EyeOff, Lock, Search, Trash2 } from 'lucide-react';
import {
  closeElectionAction,
  togglePublishElectionAction,
  archiveElectionAction,
  restoreElectionAction,
  permanentDeleteElectionAction,
} from '@/app/admin/governance/actions';

export interface AdminElectionRow {
  id: string;
  title: string;
  election_type: string;
  ends_at: string;
  is_active: boolean;
  is_published: boolean;
  is_archived: boolean;
  votes_count: number;
}

export function AdminElectionsClient({ elections }: { elections: AdminElectionRow[] }) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'closed' | 'archived'>('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [removing, setRemoving] = useState<AdminElectionRow | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return elections.filter((e) => {
      if (statusFilter === 'archived') {
        if (!e.is_archived) return false;
      } else {
        if (e.is_archived) return false;
        if (statusFilter === 'open' && !e.is_active) return false;
        if (statusFilter === 'closed' && e.is_active) return false;
      }
      if (typeFilter !== 'all' && e.election_type !== typeFilter) return false;
      if (!q) return true;
      return e.title.toLowerCase().includes(q);
    });
  }, [elections, query, statusFilter, typeFilter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <div className="flex flex-1 min-w-[180px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5">
          <Search className="h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search elections or amendments..."
            className="w-full outline-none"
          />
        </div>
        {(['all', 'open', 'closed', 'archived'] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`rounded-lg px-2.5 py-1.5 font-semibold capitalize ${
              statusFilter === st
                ? 'bg-[var(--brand-green)] text-white'
                : 'border border-slate-300 bg-white text-slate-700'
            }`}
          >
            {st}
          </button>
        ))}
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
        >
          <option value="all">All Types</option>
          <option value="office_election">Office Election</option>
          <option value="bye_law_amendment">Bye-Law Amendment</option>
        </select>
        {(query || statusFilter !== 'all' || typeFilter !== 'all') && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setStatusFilter('all');
              setTypeFilter('all');
            }}
            className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-700"
          >
            Clear filters
          </button>
        )}
      </div>

      <div className="space-y-2 text-xs">
        {filtered.map((el) => (
          <div
            key={el.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3"
          >
            <div>
              <p className="font-bold text-slate-900">{el.title}</p>
              <p className="text-[11px] text-slate-500">
                {el.election_type.replace('_', ' ')} · Ends {new Date(el.ends_at).toLocaleString()} ·{' '}
                {el.votes_count} secret ballot(s) ·{' '}
                {el.is_archived ? 'Archived' : el.is_active ? 'Open' : 'Closed'} ·{' '}
                {el.is_published ? 'Published' : 'Unpublished'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {!el.is_archived && el.is_active && (
                <form action={closeElectionAction}>
                  <input type="hidden" name="election_id" value={el.id} />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 font-semibold text-white"
                  >
                    <Lock className="h-3 w-3" />
                    Close
                  </button>
                </form>
              )}

              {!el.is_archived && (
                <form action={togglePublishElectionAction}>
                  <input type="hidden" name="election_id" value={el.id} />
                  <input type="hidden" name="publish" value={el.is_published ? 'false' : 'true'} />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700"
                  >
                    {el.is_published ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                    {el.is_published ? 'Unpublish' : 'Publish'}
                  </button>
                </form>
              )}

              {el.is_archived ? (
                <form action={restoreElectionAction}>
                  <input type="hidden" name="election_id" value={el.id} />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 font-semibold text-white"
                  >
                    <ArchiveRestore className="h-3 w-3" />
                    Restore
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setRemoving(el)}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 font-semibold text-red-700"
                >
                  <Trash2 className="h-3 w-3" />
                  Remove
                </button>
              )}
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <p className="text-xs text-slate-500">No elections or amendments found.</p>
        )}
      </div>

      {removing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 space-y-4 shadow-xl text-xs">
            <h3 className="text-base font-bold text-slate-900">Confirm Vote Removal</h3>
            <p className="text-slate-600">
              Remove <strong>{removing.title}</strong>? Moving to Archive hides it while keeping secret ballots intact and allowing Restore.
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setRemoving(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 font-semibold text-slate-700"
              >
                Cancel
              </button>
              <form
                action={async (fd) => {
                  await archiveElectionAction(fd);
                  setRemoving(null);
                }}
              >
                <input type="hidden" name="election_id" value={removing.id} />
                <button
                  type="submit"
                  className="rounded-xl bg-amber-600 px-4 py-2 font-semibold text-white"
                >
                  Move to Archive
                </button>
              </form>
              {removing.votes_count === 0 && (
                <form
                  action={async (fd) => {
                    await permanentDeleteElectionAction(fd);
                    setRemoving(null);
                  }}
                >
                  <input type="hidden" name="election_id" value={removing.id} />
                  <button
                    type="submit"
                    className="rounded-xl bg-red-600 px-4 py-2 font-semibold text-white"
                  >
                    Delete Permanently
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
