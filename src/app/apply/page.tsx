'use client';

import { useActionState, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, UserPlus, ShieldAlert } from 'lucide-react';
import { submitMemberApplicationAction, type ApplyState } from './actions';

const initialState: ApplyState = {};

export default function ApplyPage() {
  const [state, dispatch, pending] = useActionState(submitMemberApplicationAction, initialState);
  const [dob, setDob] = useState('');

  const isUnder18 = useMemo(() => {
    if (!dob) return false;
    const birth = new Date(dob);
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    const m = today.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
    return age < 18;
  }, [dob]);

  return (
    <div className="min-h-screen bg-[var(--surface-muted)] px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-2xl space-y-5">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[var(--brand-green)]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Home</span>
        </Link>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
          <div className="flex items-center gap-2.5 text-[var(--brand-green)]">
            <UserPlus className="h-6 w-6" />
            <h1 className="text-2xl font-extrabold text-slate-900">New Member Application</h1>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Apply to join Kadaure Youth Committee for Qur&apos;anic Recitation and Development Concept (KYCQRDC).
          </p>

          {state.success && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 space-y-2">
              <p>{state.success}</p>
              {state.credentials && (
                <div className="rounded-lg border border-emerald-300 bg-white p-3 text-xs space-y-1">
                  <p className="font-bold text-slate-900">Your Generated Login Credentials (save these!):</p>
                  <p>
                    <span className="text-slate-500">Email / Gmail:</span>{' '}
                    <span className="font-mono font-semibold text-slate-900">{state.credentials.email}</span>
                  </p>
                  <p>
                    <span className="text-slate-500">Generated Strong Password:</span>{' '}
                    <span className="font-mono font-semibold text-slate-900">{state.credentials.password}</span>
                  </p>
                  <p className="text-amber-800 pt-1">
                    Note: You can sign in at /login under the Member tab once Admin approves your application.
                  </p>
                </div>
              )}
            </div>
          )}
          {state.error && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
              {state.error}
            </div>
          )}

          <form action={dispatch} className="mt-6 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="full_name" className="block text-sm font-medium text-slate-700">
                  Full Name *
                </label>
                <input
                  id="full_name"
                  name="full_name"
                  required
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="photo" className="block text-sm font-medium text-slate-700">
                  Passport Photo (JPEG/PNG, max 2MB)
                </label>
                <input
                  id="photo"
                  name="photo"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="mt-1 block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-1.5 file:font-semibold file:text-[var(--brand-green)]"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="phone" className="block text-sm font-medium text-slate-700">
                  Phone Number *
                </label>
                <input
                  id="phone"
                  name="phone"
                  required
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-slate-700">
                  Email Address *
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="address" className="block text-sm font-medium text-slate-700">
                Residential Address *
              </label>
              <input
                id="address"
                name="address"
                required
                className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="dob" className="block text-sm font-medium text-slate-700">
                  Date of Birth *
                </label>
                <input
                  id="dob"
                  name="dob"
                  type="date"
                  required
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="gender" className="block text-sm font-medium text-slate-700">
                  Gender *
                </label>
                <select
                  id="gender"
                  name="gender"
                  required
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                >
                  <option value="">Select...</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                </select>
              </div>
            </div>

            {isUnder18 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-amber-900">
                  <ShieldAlert className="h-4 w-4" />
                  <span>Parent / Guardian Consent Required (Under 18)</span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="guardian_name" className="block text-xs font-medium text-amber-900">
                      Parent / Guardian Full Name *
                    </label>
                    <input
                      id="guardian_name"
                      name="guardian_name"
                      required={isUnder18}
                      className="mt-1 block w-full rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="guardian_phone" className="block text-xs font-medium text-amber-900">
                      Parent / Guardian Phone *
                    </label>
                    <input
                      id="guardian_phone"
                      name="guardian_phone"
                      required={isUnder18}
                      className="mt-1 block w-full rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-sm"
                    />
                  </div>
                </div>
                <label className="flex items-start gap-2 text-xs text-amber-900">
                  <input type="checkbox" name="guardian_consent" required={isUnder18} className="mt-0.5" />
                  <span>I confirm that my parent or legal guardian consents to my membership application.</span>
                </label>
              </div>
            )}

            <div>
              <label htmlFor="reason_for_joining" className="block text-sm font-medium text-slate-700">
                Reason for Joining *
              </label>
              <textarea
                id="reason_for_joining"
                name="reason_for_joining"
                rows={3}
                required
                className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={pending}
              className="w-full rounded-xl bg-[var(--brand-green)] px-5 py-3 text-sm font-semibold text-white hover:bg-[var(--brand-green-dark)] disabled:opacity-60"
            >
              {pending ? 'Submitting Application...' : 'Submit Application'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
