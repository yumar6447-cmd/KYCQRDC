'use client';

import { useMemo, useState } from 'react';
import { ArchiveRestore, Eye, EyeOff, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import {
  createProgramAction,
  updateProgramAction,
  removeProgramAction,
  restoreProgramAction,
  togglePublishProgramAction,
  permanentDeleteProgramAction,
} from '@/app/admin/programs/actions';

export interface ManagedProgramRow {
  id: string;
  title_en: string;
  program_type: string;
  description: string | null;
  start_date: string | null;
  end_date: string | null;
  registration_deadline: string | null;
  base_fee: number;
  student_registration_fee: number;
  max_students_per_school: number | null;
  is_published: boolean;
  is_archived: boolean;
  is_yearly: boolean;
  registered_schools_count: number;
  registered_students_count: number;
  has_attached_records: boolean;
}

export function ProgramsManagerClient({ programs }: { programs: ManagedProgramRow[] }) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft' | 'archived'>('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [viewing, setViewing] = useState<ManagedProgramRow | null>(null);
  const [editing, setEditing] = useState<ManagedProgramRow | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<ManagedProgramRow | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const types = useMemo(
    () => Array.from(new Set(programs.map((p) => p.program_type))).sort(),
    [programs]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return programs.filter((p) => {
      if (statusFilter === 'published' && (p.is_archived || !p.is_published)) return false;
      if (statusFilter === 'draft' && (p.is_archived || p.is_published)) return false;
      if (statusFilter === 'archived' && !p.is_archived) return false;
      if (typeFilter !== 'all' && p.program_type !== typeFilter) return false;
      if (dateFilter && p.start_date !== dateFilter && p.registration_deadline !== dateFilter) return false;
      if (!q) return true;
      return (
        p.title_en.toLowerCase().includes(q) ||
        p.program_type.toLowerCase().includes(q) ||
        (p.description ?? '').toLowerCase().includes(q)
      );
    });
  }, [programs, query, statusFilter, typeFilter, dateFilter]);

  function clearFilters() {
    setQuery('');
    setStatusFilter('all');
    setTypeFilter('all');
    setDateFilter('');
  }

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-1 min-w-[220px] items-center gap-2 rounded-xl border border-slate-300 px-3 py-2">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search programs by title, type, or description..."
              className="w-full text-sm outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-4 w-4" />
            Add Program
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {(['all', 'published', 'draft', 'archived'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`rounded-xl px-3 py-1.5 font-semibold capitalize ${
                statusFilter === tab
                  ? 'bg-[var(--brand-green)] text-white'
                  : 'border border-slate-300 bg-white text-slate-700'
              }`}
            >
              {tab}
            </button>
          ))}

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5"
          >
            <option value="all">All Types</option>
            {types.map((t) => (
              <option key={t} value={t}>
                {t.replace('_', ' ')}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            title="Filter by start or deadline date"
            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5"
          />

          {(query || statusFilter !== 'all' || typeFilter !== 'all' || dateFilter) && (
            <button
              type="button"
              onClick={clearFilters}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-100"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Create Form */}
      {showCreate && (
        <section className="rounded-2xl border border-emerald-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Create New Program / Project</h2>
            <button type="button" onClick={() => setShowCreate(false)} className="text-slate-500">
              <X className="h-4 w-4" />
            </button>
          </div>
          <form action={createProgramAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
            <input name="title_en" required placeholder="Program Title" className="rounded-xl border border-slate-300 px-3 py-2 sm:col-span-2" />
            <select name="program_type" className="rounded-xl border border-slate-300 px-3 py-2">
              <option value="musabaqa">Musabaqa</option>
              <option value="matayassara">Matayassara</option>
              <option value="muhadara">Muhadara</option>
              <option value="musaffa">Musaffa</option>
              <option value="inter_school">Inter-School</option>
              <option value="project">Committee Project</option>
              <option value="other">Other</option>
            </select>
            <input name="base_fee" type="number" defaultValue={5000} placeholder="School Fee (₦)" className="rounded-xl border border-slate-300 px-3 py-2" />
            <input name="student_registration_fee" type="number" defaultValue={2000} placeholder="Student Fee (₦)" className="rounded-xl border border-slate-300 px-3 py-2" />
            <input name="max_students_per_school" type="number" placeholder="Max Students / School" className="rounded-xl border border-slate-300 px-3 py-2" />
            <label className="space-y-1">
              <span className="font-semibold text-slate-600">Start Date</span>
              <input name="start_date" type="date" className="w-full rounded-xl border border-slate-300 px-3 py-2" />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-600">Registration Deadline</span>
              <input name="registration_deadline" type="date" className="w-full rounded-xl border border-slate-300 px-3 py-2" />
            </label>
            <select name="fee_type" className="rounded-xl border border-slate-300 px-3 py-2">
              <option value="per_school">Per School</option>
              <option value="per_student">Per Student</option>
            </select>
            <textarea name="description" rows={2} placeholder="Program description..." className="rounded-xl border border-slate-300 px-3 py-2 sm:col-span-2 lg:col-span-3" />
            <div className="sm:col-span-2 lg:col-span-3">
              <button type="submit" className="rounded-xl bg-[var(--brand-green)] px-5 py-2 font-semibold text-white">
                Publish Program
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Programs Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-600">
            <tr>
              <th className="px-4 py-3">Program</th>
              <th className="px-4 py-3">Dates</th>
              <th className="px-4 py-3">Fees (₦)</th>
              <th className="px-4 py-3">Schools / Students</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((p) => (
              <tr key={p.id} className={p.is_archived ? 'bg-slate-50/70 text-slate-500' : ''}>
                <td className="px-4 py-3">
                  <p className="font-bold text-slate-900">{p.title_en}</p>
                  <p className="text-[11px] uppercase text-slate-500">{p.program_type.replace('_', ' ')}</p>
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <p>Start: {p.start_date ? new Date(p.start_date).toLocaleDateString() : 'TBD'}</p>
                  <p className="text-slate-500">
                    Deadline: {p.registration_deadline ? new Date(p.registration_deadline).toLocaleDateString() : '—'}
                  </p>
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <p>School: ₦{Number(p.base_fee).toLocaleString()}</p>
                  <p className="text-slate-500">Student: ₦{Number(p.student_registration_fee).toLocaleString()}</p>
                </td>
                <td className="px-4 py-3 whitespace-nowrap font-semibold">
                  <span>{p.registered_schools_count} school(s)</span>
                  <span className="mx-1 text-slate-300">·</span>
                  <span>{p.registered_students_count} student(s)</span>
                </td>
                <td className="px-4 py-3">
                  {p.is_archived ? (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                      Archived
                    </span>
                  ) : p.is_published ? (
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                      Published
                    </span>
                  ) : (
                    <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                      Draft
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setViewing(p)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      View
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditing(p)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </button>

                    {!p.is_archived && (
                      <form action={togglePublishProgramAction} className="inline">
                        <input type="hidden" name="program_id" value={p.id} />
                        <input type="hidden" name="publish" value={p.is_published ? 'false' : 'true'} />
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          {p.is_published ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                          {p.is_published ? 'Unpublish' : 'Publish'}
                        </button>
                      </form>
                    )}

                    {p.is_archived ? (
                      <form action={restoreProgramAction} className="inline">
                        <input type="hidden" name="program_id" value={p.id} />
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 font-semibold text-white hover:bg-emerald-700"
                        >
                          <ArchiveRestore className="h-3.5 w-3.5" />
                          Restore
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmRemove(p)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 font-semibold text-red-700 hover:bg-red-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  No matching programs found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* View Modal */}
      {viewing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 space-y-3 shadow-xl text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-base font-bold text-slate-900">{viewing.title_en}</h3>
              <button type="button" onClick={() => setViewing(null)}>
                <X className="h-4 w-4 text-slate-500" />
              </button>
            </div>
            <p><strong>Type:</strong> {viewing.program_type.replace('_', ' ')}</p>
            <p><strong>Status:</strong> {viewing.is_archived ? 'Archived' : viewing.is_published ? 'Published' : 'Draft'}</p>
            <p><strong>Start Date:</strong> {viewing.start_date || 'TBD'} · <strong>Deadline:</strong> {viewing.registration_deadline || '—'}</p>
            <p><strong>School Fee:</strong> ₦{viewing.base_fee.toLocaleString()} · <strong>Student Fee:</strong> ₦{viewing.student_registration_fee.toLocaleString()}</p>
            <p><strong>Registrations:</strong> {viewing.registered_schools_count} school(s), {viewing.registered_students_count} student(s)</p>
            {viewing.description && <p className="whitespace-pre-line text-slate-700 pt-2">{viewing.description}</p>}
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Edit Program</h3>
              <button type="button" onClick={() => setEditing(null)}>
                <X className="h-4 w-4 text-slate-500" />
              </button>
            </div>
            <form
              action={async (fd) => {
                await updateProgramAction(fd);
                setEditing(null);
              }}
              className="space-y-3 text-xs"
            >
              <input type="hidden" name="program_id" value={editing.id} />
              <label className="block space-y-1">
                <span className="font-semibold text-slate-700">Title</span>
                <input name="title_en" required defaultValue={editing.title_en} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-slate-700">Description</span>
                <textarea name="description" rows={2} defaultValue={editing.description ?? ''} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="font-semibold text-slate-700">School Fee (₦)</span>
                  <input name="base_fee" type="number" defaultValue={editing.base_fee} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-slate-700">Student Fee (₦)</span>
                  <input name="student_registration_fee" type="number" defaultValue={editing.student_registration_fee} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-slate-700">Start Date</span>
                  <input name="start_date" type="date" defaultValue={editing.start_date ?? ''} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-slate-700">Registration Deadline</span>
                  <input name="registration_deadline" type="date" defaultValue={editing.registration_deadline ?? ''} className="w-full rounded-xl border border-slate-300 px-3 py-2" />
                </label>
              </div>
              <label className="flex items-center gap-2 font-semibold text-slate-700">
                <input type="checkbox" name="is_published" defaultChecked={editing.is_published} />
                <span>Published on public dashboard</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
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

      {/* Confirmation Modal for Remove / Archive / Permanent Delete */}
      {confirmRemove && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 space-y-4 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">Confirm Program Removal</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Choose how to remove <strong>{confirmRemove.title_en}</strong>. Moving to Archive hides it from public &amp; school portals while preserving all records and allowing Restore.
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmRemove(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <form
                action={async (fd) => {
                  await removeProgramAction(fd);
                  setConfirmRemove(null);
                }}
              >
                <input type="hidden" name="program_id" value={confirmRemove.id} />
                <button
                  type="submit"
                  className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700"
                >
                  Move to Archive
                </button>
              </form>
              {!confirmRemove.has_attached_records && (
                <form
                  action={async (fd) => {
                    await permanentDeleteProgramAction(fd);
                    setConfirmRemove(null);
                  }}
                >
                  <input type="hidden" name="program_id" value={confirmRemove.id} />
                  <button
                    type="submit"
                    className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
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
