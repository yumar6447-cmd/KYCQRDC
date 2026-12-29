'use client';

import { useMemo, useState } from 'react';
import { ArchiveRestore, Eye, EyeOff, Pencil, Search, Trash2, X } from 'lucide-react';
import {
  updateNewsPostAction,
  togglePublishNewsPostAction,
  archiveNewsPostAction,
  restoreNewsPostAction,
  permanentDeleteNewsPostAction,
} from '@/app/admin/cms/actions';

export interface AdminNewsRow {
  id: string;
  title_en: string;
  body_en: string;
  is_published: boolean;
  is_archived: boolean;
  created_at: string;
}

export function AdminNewsClient({ posts }: { posts: AdminNewsRow[] }) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft' | 'archived'>('all');
  const [dateFilter, setDateFilter] = useState('');
  const [editing, setEditing] = useState<AdminNewsRow | null>(null);
  const [removing, setRemoving] = useState<AdminNewsRow | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return posts.filter((p) => {
      if (statusFilter === 'published' && (p.is_archived || !p.is_published)) return false;
      if (statusFilter === 'draft' && (p.is_archived || p.is_published)) return false;
      if (statusFilter === 'archived' && !p.is_archived) return false;
      if (dateFilter && p.created_at.slice(0, 10) !== dateFilter) return false;
      if (!q) return true;
      return (
        p.title_en.toLowerCase().includes(q) ||
        p.body_en.toLowerCase().includes(q)
      );
    });
  }, [posts, query, statusFilter, dateFilter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <div className="flex flex-1 min-w-[180px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5">
          <Search className="h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search news & announcements..."
            className="w-full outline-none"
          />
        </div>
        {(['all', 'published', 'draft', 'archived'] as const).map((st) => (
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
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
        />
        {(query || statusFilter !== 'all' || dateFilter) && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setStatusFilter('all');
              setDateFilter('');
            }}
            className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-700"
          >
            Clear filters
          </button>
        )}
      </div>

      <div className="space-y-2 text-xs">
        {filtered.map((n) => (
          <div
            key={n.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3"
          >
            <div className="min-w-0 flex-1">
              <p className="font-bold text-slate-900 truncate">{n.title_en}</p>
              <p className="text-[11px] text-slate-500">
                {new Date(n.created_at).toLocaleDateString()} ·{' '}
                {n.is_archived ? 'Archived' : n.is_published ? 'Published' : 'Draft'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setEditing(n)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700"
              >
                <Pencil className="h-3 w-3" />
                Edit
              </button>

              {!n.is_archived && (
                <form action={togglePublishNewsPostAction}>
                  <input type="hidden" name="post_id" value={n.id} />
                  <input type="hidden" name="publish" value={n.is_published ? 'false' : 'true'} />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700"
                  >
                    {n.is_published ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                    {n.is_published ? 'Unpublish' : 'Publish'}
                  </button>
                </form>
              )}

              {n.is_archived ? (
                <form action={restoreNewsPostAction}>
                  <input type="hidden" name="post_id" value={n.id} />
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
                  onClick={() => setRemoving(n)}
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
          <p className="text-xs text-slate-500">No news or announcements match your filter.</p>
        )}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 space-y-4 shadow-xl text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Edit News / Announcement</h3>
              <button type="button" onClick={() => setEditing(null)}>
                <X className="h-4 w-4 text-slate-500" />
              </button>
            </div>
            <form
              action={async (fd) => {
                await updateNewsPostAction(fd);
                setEditing(null);
              }}
              className="space-y-3"
            >
              <input type="hidden" name="post_id" value={editing.id} />
              <input name="title_en" required defaultValue={editing.title_en} className="w-full rounded-xl border border-slate-300 px-3 py-2 font-semibold" />
              <textarea name="body_en" required rows={5} defaultValue={editing.body_en} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditing(null)} className="rounded-xl border border-slate-300 px-4 py-2 font-semibold text-slate-700">
                  Cancel
                </button>
                <button type="submit" className="rounded-xl bg-[var(--brand-green)] px-5 py-2 font-semibold text-white">
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {removing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 space-y-4 shadow-xl text-xs">
            <h3 className="text-base font-bold text-slate-900">Confirm News Removal</h3>
            <p className="text-slate-600">
              Remove <strong>{removing.title_en}</strong>? Moving to Archive removes it from the public site and portals while allowing Restore.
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
                  await archiveNewsPostAction(fd);
                  setRemoving(null);
                }}
              >
                <input type="hidden" name="post_id" value={removing.id} />
                <button type="submit" className="rounded-xl bg-amber-600 px-4 py-2 font-semibold text-white">
                  Move to Archive
                </button>
              </form>
              <form
                action={async (fd) => {
                  await permanentDeleteNewsPostAction(fd);
                  setRemoving(null);
                }}
              >
                <input type="hidden" name="post_id" value={removing.id} />
                <button type="submit" className="rounded-xl bg-red-600 px-4 py-2 font-semibold text-white">
                  Delete Permanently
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
