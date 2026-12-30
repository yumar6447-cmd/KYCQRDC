'use client';

import { useActionState, useState } from 'react';
import { Calendar, CheckCircle2, Clock } from 'lucide-react';
import { respondToInterviewAction, type ApplicantInterviewState } from './actions';

const initialState: ApplicantInterviewState = {};

export function ApplicantInterviewClient({
  token,
  applicantName,
  scheduledAt,
  venueOrLink,
  isOnline,
  whatToBring,
  contactPerson,
  contactPhone,
  currentResponse,
  status,
}: {
  token: string;
  applicantName: string;
  scheduledAt: string;
  venueOrLink: string;
  isOnline: boolean;
  whatToBring: string | null;
  contactPerson: string | null;
  contactPhone: string | null;
  currentResponse: string;
  status: string;
}) {
  const [state, dispatch, pending] = useActionState(respondToInterviewAction, initialState);
  const [mode, setMode] = useState<'confirm' | 'reschedule'>('confirm');

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8 space-y-5">
      <div>
        <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-[var(--brand-green)] border border-emerald-200">
          KYCQRDC Membership Interview
        </span>
        <h1 className="mt-3 text-xl font-extrabold text-slate-900">
          Assalamu Alaikum, {applicantName}
        </h1>
        <p className="mt-1 text-xs text-slate-500">
          Status: <strong className="capitalize">{status}</strong> · Current Response:{' '}
          <strong className="capitalize">{currentResponse.replace('_', ' ')}</strong>
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-sm text-slate-700">
        <p className="flex items-center gap-2 font-semibold text-slate-900">
          <Calendar className="h-4 w-4 text-[var(--brand-green)]" />
          <span>{new Date(scheduledAt).toLocaleString()}</span>
        </p>
        <p className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-slate-500" />
          <span>
            <strong>{isOnline ? 'Online Link:' : 'Venue:'}</strong> {venueOrLink}
          </span>
        </p>
        <p className="text-xs">
          <strong>What to Bring:</strong> {whatToBring || 'Valid ID and original documents'}
        </p>
        <p className="text-xs">
          <strong>Contact:</strong> {contactPerson || 'KYCQRDC Secretariat'}{' '}
          {contactPhone ? `(${contactPhone})` : ''}
        </p>
      </div>

      {state.success && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-900">
          {state.success}
        </div>
      )}
      {state.error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
          {state.error}
        </div>
      )}

      {status === 'scheduled' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setMode('confirm')}
              className={`rounded-xl px-4 py-2 text-xs font-semibold ${
                mode === 'confirm'
                  ? 'bg-[var(--brand-green)] text-white'
                  : 'border border-slate-300 bg-white text-slate-700'
              }`}
            >
              Confirm Attendance
            </button>
            <button
              type="button"
              onClick={() => setMode('reschedule')}
              className={`rounded-xl px-4 py-2 text-xs font-semibold ${
                mode === 'reschedule'
                  ? 'bg-amber-600 text-white'
                  : 'border border-slate-300 bg-white text-slate-700'
              }`}
            >
              Request New Time
            </button>
          </div>

          {mode === 'confirm' ? (
            <form action={dispatch}>
              <input type="hidden" name="token" value={token} />
              <input type="hidden" name="response" value="confirmed" />
              <button
                type="submit"
                disabled={pending}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--brand-green)] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                {pending ? 'Confirming...' : 'I Confirm My Attendance'}
              </button>
            </form>
          ) : (
            <form action={dispatch} className="space-y-3 text-xs">
              <input type="hidden" name="token" value={token} />
              <input type="hidden" name="response" value="reschedule_requested" />
              <textarea
                name="reschedule_reason"
                required
                rows={3}
                placeholder="Reason for requesting a new time *"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                name="requested_time_note"
                placeholder="Preferred date/time (optional)"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={pending}
                className="rounded-xl bg-amber-600 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              >
                {pending ? 'Submitting Request...' : 'Submit Reschedule Request'}
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
