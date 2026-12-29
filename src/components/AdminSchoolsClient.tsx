'use client';

import { useMemo, useState } from 'react';
import { ArchiveRestore, CheckCircle2, Eye, Search, ShieldCheck, Trash2, X, XCircle } from 'lucide-react';
import {
  decideSchoolAction,
  verifySchoolPaymentAction,
  archiveSchoolAction,
  restoreSchoolAction,
  permanentDeleteSchoolAction,
} from '@/app/admin/programs/actions';

export interface AdminSchoolRow {
  id: string;
  registration_ref: string | null;
  school_code: string | null;
  name: string;
  name_ar: string | null;
  school_type: string | null;
  established_date: string | null;
  address: string;
  area: string | null;
  lga: string | null;
  phone: string;
  email: string;
  teachers_count: number;
  student_count_estimate: number;
  head_name: string;
  head_phone: string | null;
  head_email: string | null;
  contact_person: string;
  contact_position: string | null;
  contact_phone: string | null;
  contact_whatsapp: string | null;
  contact_email: string | null;
  payment_method: string | null;
  payment_date: string | null;
  payment_amount: number;
  payment_receipt_url: string | null;
  payment_verified: boolean;
  agreement_accepted: boolean;
  agreement_name: string | null;
  agreement_version: string | null;
  agreement_accepted_at: string | null;
  representative_name: string | null;
  agreement_date: string | null;
  status: string;
  decision_reason: string | null;
  created_at: string;
  is_archived: boolean;
  has_attached_records: boolean;
}

export function AdminSchoolsClient({ schools }: { schools: AdminSchoolRow[] }) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected' | 'archived'>('all');
  const [dateFilter, setDateFilter] = useState('');
  const [selected, setSelected] = useState<AdminSchoolRow | null>(null);
  const [rejecting, setRejecting] = useState<AdminSchoolRow | null>(null);
  const [removing, setRemoving] = useState<AdminSchoolRow | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return schools.filter((s) => {
      if (statusFilter === 'archived') {
        if (!s.is_archived) return false;
      } else {
        if (s.is_archived) return false;
        if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      }
      if (dateFilter && s.created_at.slice(0, 10) !== dateFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q) ||
        (s.school_code ?? '').toLowerCase().includes(q) ||
        (s.registration_ref ?? '').toLowerCase().includes(q) ||
        s.contact_person.toLowerCase().includes(q)
      );
    });
  }, [schools, query, statusFilter, dateFilter]);

  return (
    <div className="space-y-5">
      {/* Search & Status Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-1 min-w-[220px] items-center gap-2 rounded-xl border border-slate-300 px-3 py-2">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by school name, School ID, ref, email, phone, or contact..."
            className="w-full text-sm outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'pending', 'approved', 'rejected', 'archived'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold capitalize ${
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
            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
          />
          {(query || statusFilter !== 'all' || dateFilter) && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setStatusFilter('all');
                setDateFilter('');
              }}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Schools Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-600">
            <tr>
              <th className="px-4 py-3">School</th>
              <th className="px-4 py-3">Date Submitted</th>
              <th className="px-4 py-3">Contact</th>
              <th className="px-4 py-3">Payment</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((s) => (
              <tr key={s.id}>
                <td className="px-4 py-3">
                  <p className="font-bold text-slate-900">{s.name}</p>
                  <p className="text-[11px] font-mono text-slate-500">
                    {s.school_code ?? s.registration_ref ?? 'No Ref'}
                  </p>
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                  {new Date(s.created_at).toLocaleDateString()}
                </td>
                <td className="px-4 py-3">
                  <p className="font-medium text-slate-800">{s.contact_person}</p>
                  <p className="text-slate-500">{s.phone} · {s.email}</p>
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <p className="font-semibold">₦{Number(s.payment_amount).toLocaleString()}</p>
                  <span
                    className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      s.payment_verified
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {s.payment_verified ? 'Verified' : 'Unverified'}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                      s.status === 'approved'
                        ? 'bg-emerald-100 text-emerald-800'
                        : s.status === 'rejected'
                        ? 'bg-red-100 text-red-700'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {s.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelected(s)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      View Details
                    </button>

                    {!s.payment_verified && (
                      <form action={verifySchoolPaymentAction} className="inline">
                        <input type="hidden" name="school_id" value={s.id} />
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 font-semibold text-white"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Verify Payment
                        </button>
                      </form>
                    )}

                    {s.status !== 'approved' && (
                      <form action={decideSchoolAction} className="inline">
                        <input type="hidden" name="school_id" value={s.id} />
                        <input type="hidden" name="decision" value="approved" />
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand-green)] px-2.5 py-1 font-semibold text-white"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve
                        </button>
                      </form>
                    )}

                    {s.status !== 'rejected' && !s.is_archived && (
                      <button
                        type="button"
                        onClick={() => setRejecting(s)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 font-semibold text-red-700"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Reject
                      </button>
                    )}

                    {s.is_archived ? (
                      <form action={restoreSchoolAction} className="inline">
                        <input type="hidden" name="school_id" value={s.id} />
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 font-semibold text-white"
                        >
                          <ArchiveRestore className="h-3.5 w-3.5" />
                          Restore
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setRemoving(s)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 font-semibold text-red-700"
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
                  No schools match your filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* View Details Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 space-y-4 shadow-xl text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">{selected.name}</h3>
                <p className="text-slate-500">
                  {selected.school_code ?? selected.registration_ref ?? 'Pending'} · Status:{' '}
                  <strong className="capitalize">{selected.status}</strong>
                </p>
              </div>
              <button type="button" onClick={() => setSelected(null)}>
                <X className="h-4 w-4 text-slate-500" />
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl bg-slate-50 p-3 space-y-1">
                <p className="font-bold text-slate-900">School Details</p>
                <p>Arabic Name: {selected.name_ar || '—'}</p>
                <p>Type: {selected.school_type || '—'}</p>
                <p>Address: {selected.address}, {selected.area}, {selected.lga}</p>
                <p>Phone: {selected.phone} · Email: {selected.email}</p>
                <p>Teachers: {selected.teachers_count} · Students Est: {selected.student_count_estimate}</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 space-y-1">
                <p className="font-bold text-slate-900">Head of School &amp; Contact Person</p>
                <p>Head: {selected.head_name} ({selected.head_phone || '—'}, {selected.head_email || '—'})</p>
                <p>Contact: {selected.contact_person} ({selected.contact_position || '—'})</p>
                <p>Phone: {selected.contact_phone || '—'} · WhatsApp: {selected.contact_whatsapp || '—'}</p>
                <p>Contact Email: {selected.contact_email || '—'}</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 space-y-1">
                <p className="font-bold text-slate-900">Payment Details</p>
                <p>Amount Paid: ₦{Number(selected.payment_amount).toLocaleString()}</p>
                <p>Method: {selected.payment_method || '—'} · Date: {selected.payment_date || '—'}</p>
                <p>Verification: {selected.payment_verified ? 'Verified by Admin' : 'Not yet verified'}</p>
                {selected.payment_receipt_url && (
                  <a
                    href={selected.payment_receipt_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block pt-1 font-semibold text-[var(--brand-green)] underline"
                  >
                    View Uploaded Receipt →
                  </a>
                )}
              </div>
              <div className="rounded-xl bg-slate-50 p-3 space-y-1">
                <p className="font-bold text-slate-900">Agreement Record</p>
                <p>Accepted: {selected.agreement_accepted ? 'Yes' : 'No'}</p>
                <p>Version: {selected.agreement_version || '—'}</p>
                <p>Signer: {selected.agreement_name || selected.representative_name || '—'}</p>
                <p>
                  Timestamp:{' '}
                  {selected.agreement_accepted_at
                    ? new Date(selected.agreement_accepted_at).toLocaleString()
                    : selected.agreement_date || '—'}
                </p>
              </div>
            </div>

            {selected.decision_reason && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-red-800">
                <strong>Rejection / Decision Reason:</strong> {selected.decision_reason}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {rejecting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 space-y-4 shadow-xl text-xs">
            <h3 className="text-base font-bold text-slate-900">Reject School Registration</h3>
            <p className="text-slate-600">
              Provide a reason for rejecting <strong>{rejecting.name}</strong>. This reason will be emailed to the school.
            </p>
            <form
              action={async (fd) => {
                await decideSchoolAction(fd);
                setRejecting(null);
              }}
              className="space-y-3"
            >
              <input type="hidden" name="school_id" value={rejecting.id} />
              <input type="hidden" name="decision" value="rejected" />
              <textarea
                name="reason"
                required
                rows={3}
                placeholder="Enter rejection reason..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRejecting(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-red-600 px-4 py-2 font-semibold text-white"
                >
                  Confirm Rejection
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Remove / Archive / Permanent Delete Modal */}
      {removing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 space-y-4 shadow-xl text-xs">
            <h3 className="text-base font-bold text-slate-900">Confirm School Removal</h3>
            <p className="text-slate-600">
              Removing <strong>{removing.name}</strong> revokes its School Portal access immediately. You can move it to Archive (with Restore) or delete permanently if no payments or registrations are attached.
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
                  await archiveSchoolAction(fd);
                  setRemoving(null);
                }}
              >
                <input type="hidden" name="school_id" value={removing.id} />
                <button
                  type="submit"
                  className="rounded-xl bg-amber-600 px-4 py-2 font-semibold text-white"
                >
                  Move to Archive
                </button>
              </form>
              {!removing.has_attached_records && (
                <form
                  action={async (fd) => {
                    await permanentDeleteSchoolAction(fd);
                    setRemoving(null);
                  }}
                >
                  <input type="hidden" name="school_id" value={removing.id} />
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
