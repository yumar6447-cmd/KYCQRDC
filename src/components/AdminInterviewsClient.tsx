'use client';

import { useActionState, useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Clock, List, Search, Send, Users } from 'lucide-react';
import {
  scheduleInterviewAction,
  rescheduleInterviewAction,
  recordInterviewOutcomeAction,
  toggleInterviewRequiredAction,
  type InterviewActionState,
} from '@/app/admin/interviews/actions';

export interface InterviewAppOption {
  id: string;
  full_name: string;
  email: string;
  status: string;
  is_under_18: boolean;
}

export interface InterviewPanelOption {
  id: string;
  full_name: string;
  membership_no: string | null;
  role_type: string;
}

export interface AdminInterviewRow {
  id: string;
  application_id: string;
  applicant_name: string;
  applicant_email: string;
  is_under_18: boolean;
  scheduled_at: string;
  venue_or_link: string;
  is_online: boolean;
  what_to_bring: string | null;
  contact_person: string | null;
  contact_phone: string | null;
  panel_names: string[];
  applicant_response: string;
  reschedule_reason: string | null;
  requested_time_note: string | null;
  status: string;
  outcome: string | null;
  outcome_notes: string | null;
}

const initialState: InterviewActionState = {};

export function AdminInterviewsClient({
  applications,
  panelMembers,
  interviews,
  interviewRequired,
}: {
  applications: InterviewAppOption[];
  panelMembers: InterviewPanelOption[];
  interviews: AdminInterviewRow[];
  interviewRequired: boolean;
}) {
  const [schedState, schedAction, schedPending] = useActionState(scheduleInterviewAction, initialState);
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [reminderMsg, setReminderMsg] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return interviews.filter((iv) => {
      if (statusFilter !== 'all' && iv.status !== statusFilter && iv.applicant_response !== statusFilter) {
        return false;
      }
      if (dateFilter && iv.scheduled_at.slice(0, 10) !== dateFilter) return false;
      if (!q) return true;
      return (
        iv.applicant_name.toLowerCase().includes(q) ||
        iv.applicant_email.toLowerCase().includes(q) ||
        iv.venue_or_link.toLowerCase().includes(q) ||
        iv.panel_names.some((n) => n.toLowerCase().includes(q))
      );
    });
  }, [interviews, query, statusFilter, dateFilter]);

  const calendarGroups = useMemo(() => {
    const map = new Map<string, AdminInterviewRow[]>();
    for (const iv of filtered) {
      const dayKey = iv.scheduled_at.slice(0, 10);
      const arr = map.get(dayKey) ?? [];
      arr.push(iv);
      map.set(dayKey, arr);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [filtered]);

  async function sendDueReminders() {
    setReminderMsg('Sending due reminders...');
    try {
      const res = await fetch('/api/cron/interview-reminders');
      const data = await res.json();
      setReminderMsg(
        res.ok
          ? `Checked interviews: sent ${data.sent24h ?? 0} (24h) and ${data.sentDayOf ?? 0} (day-of) reminders.`
          : data.error ?? 'Could not send reminders.'
      );
    } catch {
      setReminderMsg('Network error sending reminders.');
    }
  }

  return (
    <div className="space-y-6">
      {/* Setting & Reminder Controls */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-wrap items-center justify-between gap-4">
        <form action={toggleInterviewRequiredAction} className="flex items-center gap-3">
          <input type="hidden" name="enabled" value={interviewRequired ? 'false' : 'true'} />
          <span className="text-xs font-bold text-slate-800">
            Interview required before approval:{' '}
            <span className={interviewRequired ? 'text-[var(--brand-green)]' : 'text-amber-700'}>
              {interviewRequired ? 'ON' : 'OFF'}
            </span>
          </span>
          <button
            type="submit"
            className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            Turn {interviewRequired ? 'OFF' : 'ON'}
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void sendDueReminders()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white"
          >
            <Send className="h-3.5 w-3.5" />
            Send Due 24h / Day-Of Reminders
          </button>
          {reminderMsg && <span className="text-xs text-[var(--brand-green)] font-semibold">{reminderMsg}</span>}
        </div>
      </div>

      {/* Schedule Interview Form */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900">Schedule New Member Interview</h2>
        {schedState.success && (
          <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
            {schedState.success}
          </p>
        )}
        {schedState.error && (
          <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            {schedState.error}
          </p>
        )}
        <form action={schedAction} className="grid gap-3 sm:grid-cols-2 text-xs">
          <select name="application_id" required className="rounded-xl border border-slate-300 px-3 py-2">
            <option value="">Select Applicant...</option>
            {applications.map((a) => (
              <option key={a.id} value={a.id}>
                {a.full_name} ({a.status.replace('_', ' ')}) {a.is_under_18 ? '· Under 18' : ''}
              </option>
            ))}
          </select>

          <input
            name="scheduled_at"
            type="datetime-local"
            required
            className="rounded-xl border border-slate-300 px-3 py-2"
          />

          <input
            name="venue_or_link"
            required
            placeholder="Venue address OR online meeting link"
            className="rounded-xl border border-slate-300 px-3 py-2"
          />

          <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-slate-700">
            <input type="checkbox" name="is_online" />
            <span>Online Interview (Meeting Link)</span>
          </label>

          <input
            name="what_to_bring"
            placeholder="What to bring (e.g. National ID, Certificates)"
            className="rounded-xl border border-slate-300 px-3 py-2"
          />

          <div className="grid grid-cols-2 gap-2">
            <input
              name="contact_person"
              placeholder="Contact Person Name"
              className="rounded-xl border border-slate-300 px-3 py-2"
            />
            <input
              name="contact_phone"
              placeholder="Contact Phone"
              className="rounded-xl border border-slate-300 px-3 py-2"
            />
          </div>

          <div className="sm:col-span-2">
            <p className="mb-1 font-semibold text-slate-700">
              Interview Panel (Members / Executives — hold Ctrl/Cmd to select multiple):
            </p>
            <select name="panel_member_ids" multiple size={4} className="w-full rounded-xl border border-slate-300 px-3 py-2">
              {panelMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.full_name} ({m.role_type}) {m.membership_no ? `· ${m.membership_no}` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={schedPending}
              className="rounded-xl bg-[var(--brand-green)] px-5 py-2.5 font-semibold text-white disabled:opacity-50"
            >
              {schedPending ? 'Scheduling & Emailing...' : 'Schedule Interview & Email Applicant'}
            </button>
          </div>
        </form>
      </section>

      {/* Filters & View Toggle */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-1 min-w-[200px] items-center gap-2 rounded-xl border border-slate-300 px-3 py-1.5">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search applicant, venue, or panel member..."
              className="w-full outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 font-semibold ${
                viewMode === 'list' ? 'bg-[var(--brand-green)] text-white' : 'border border-slate-300 text-slate-700'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              List
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 font-semibold ${
                viewMode === 'calendar' ? 'bg-[var(--brand-green)] text-white' : 'border border-slate-300 text-slate-700'
              }`}
            >
              <Calendar className="h-3.5 w-3.5" />
              Calendar
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5"
          >
            <option value="all">All Statuses</option>
            <option value="scheduled">Scheduled</option>
            <option value="completed">Completed</option>
            <option value="confirmed">Applicant Confirmed</option>
            <option value="reschedule_requested">Reschedule Requested</option>
          </select>
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5"
          />
          {(query || statusFilter !== 'all' || dateFilter) && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setStatusFilter('all');
                setDateFilter('');
              }}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 font-semibold text-slate-700"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Calendar or List View */}
      {viewMode === 'calendar' ? (
        <div className="space-y-4">
          {calendarGroups.map(([day, items]) => (
            <div key={day} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2 text-xs">
              <h3 className="font-bold text-slate-900 border-b border-slate-100 pb-2">
                {new Date(`${day}T00:00:00`).toLocaleDateString(undefined, {
                  weekday: 'long',
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                })}
              </h3>
              {items.map((iv) => (
                <div key={iv.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-3">
                  <div>
                    <p className="font-bold text-slate-900">
                      {new Date(iv.scheduled_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} — {iv.applicant_name}
                    </p>
                    <p className="text-slate-600">{iv.venue_or_link}</p>
                  </div>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-[var(--brand-green)] capitalize">
                    {iv.status} · {iv.applicant_response.replace('_', ' ')}
                  </span>
                </div>
              ))}
            </div>
          ))}
          {calendarGroups.length === 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
              No interviews match your filters.
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((iv) => (
            <div key={iv.id} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 text-xs">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{iv.applicant_name}</h3>
                  <p className="text-slate-500">{iv.applicant_email} {iv.is_under_18 ? '· Under 18 (Guardian notified)' : ''}</p>
                  <p className="mt-1 inline-flex items-center gap-1 font-semibold text-[var(--brand-green)]">
                    <Clock className="h-3.5 w-3.5" />
                    {new Date(iv.scheduled_at).toLocaleString()} · {iv.venue_or_link}
                  </p>
                  {iv.panel_names.length > 0 && (
                    <p className="mt-1 inline-flex items-center gap-1 text-slate-600">
                      <Users className="h-3.5 w-3.5" />
                      Panel: {iv.panel_names.join(', ')}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold capitalize">
                    {iv.status}
                  </span>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-[var(--brand-green)] capitalize">
                    Applicant: {iv.applicant_response.replace('_', ' ')}
                  </span>
                </div>
              </div>

              {iv.applicant_response === 'reschedule_requested' && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
                  <strong>Reschedule Requested:</strong> {iv.reschedule_reason}
                  {iv.requested_time_note ? ` (Preferred: ${iv.requested_time_note})` : ''}
                </div>
              )}

              {/* Reschedule */}
              {iv.status === 'scheduled' && (
                <form action={rescheduleInterviewAction} className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                  <input type="hidden" name="interview_id" value={iv.id} />
                  <input name="scheduled_at" type="datetime-local" required className="rounded-lg border border-slate-300 px-2.5 py-1.5" />
                  <input name="venue_or_link" required defaultValue={iv.venue_or_link} className="flex-1 min-w-[160px] rounded-lg border border-slate-300 px-2.5 py-1.5" />
                  <button type="submit" className="rounded-lg bg-slate-800 px-3 py-1.5 font-semibold text-white">
                    Reschedule &amp; Email
                  </button>
                </form>
              )}

              {/* Record Outcome (Private to Super Admin & Panel) */}
              <form action={recordInterviewOutcomeAction} className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                <input type="hidden" name="interview_id" value={iv.id} />
                <input type="hidden" name="application_id" value={iv.application_id} />
                <p className="font-bold text-slate-800 inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--brand-green)]" />
                  Private Panel Outcome &amp; Notes (Hidden from Applicant)
                </p>
                <div className="grid gap-2 sm:grid-cols-3">
                  <select name="outcome" required defaultValue={iv.outcome ?? ''} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5">
                    <option value="">Select Outcome...</option>
                    <option value="recommended">Recommended</option>
                    <option value="not_recommended">Not Recommended</option>
                    <option value="needs_follow_up">Needs Follow-up</option>
                  </select>
                  <input
                    name="outcome_notes"
                    defaultValue={iv.outcome_notes ?? ''}
                    placeholder="Private panel notes..."
                    className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                  />
                </div>
                <button type="submit" className="rounded-lg bg-[var(--brand-green)] px-3 py-1.5 font-semibold text-white">
                  Save Outcome &amp; Mark Interview Completed
                </button>
              </form>
            </div>
          ))}
          {filtered.length === 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
              No interviews scheduled yet.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
