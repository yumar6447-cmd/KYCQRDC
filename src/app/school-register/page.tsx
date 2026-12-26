'use client';

import { useActionState, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, School, KeyRound } from 'lucide-react';
import { submitSchoolRegistrationAction, type SchoolRegState } from './actions';

const initialState: SchoolRegState = {};

function makeStrongPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '@#$%&*!';
  const all = upper + lower + digits + symbols;
  const pick = (pool: string) => pool[Math.floor(Math.random() * pool.length)];
  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  for (let i = chars.length; i < 12; i++) chars.push(pick(all));
  return chars.sort(() => Math.random() - 0.5).join('');
}

export default function SchoolRegisterPage() {
  const [state, dispatch, pending] = useActionState(submitSchoolRegistrationAction, initialState);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);

  function handleGenerate() {
    const pw = makeStrongPassword();
    setPassword(pw);
    setConfirmPassword(pw);
    setShowPw(true);
  }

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
            <School className="h-6 w-6" />
            <h1 className="text-2xl font-extrabold text-slate-900">School Registration</h1>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Register your school and set your password. Registered schools receive a 30% discount on applicable program fees.
          </p>

          {state.success && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 space-y-2">
              <p className="font-semibold">{state.success}</p>
              {state.credentials && (
                <div className="rounded-lg border border-emerald-300 bg-white p-3 text-xs space-y-1">
                  <p>
                    <span className="text-slate-500">School Name (for Login):</span>{' '}
                    <span className="font-semibold text-slate-900">{state.credentials.schoolName}</span>
                  </p>
                  <p>
                    <span className="text-slate-500">Email:</span>{' '}
                    <span className="font-mono text-slate-900">{state.credentials.email}</span>
                  </p>
                  <p className="text-amber-800 pt-1">
                    Once Admin approves your school, sign in at <strong>/login → School</strong> using your <strong>School Name</strong> and the password you set.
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
            <div>
              <label htmlFor="name" className="block text-sm font-medium text-slate-700">
                School Name *
              </label>
              <input id="name" name="name" required className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
            </div>

            <div>
              <label htmlFor="address" className="block text-sm font-medium text-slate-700">
                School Address *
              </label>
              <input id="address" name="address" required className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="head_name" className="block text-sm font-medium text-slate-700">
                  Head of School *
                </label>
                <input id="head_name" name="head_name" required className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
              </div>
              <div>
                <label htmlFor="contact_person" className="block text-sm font-medium text-slate-700">
                  Contact Person *
                </label>
                <input id="contact_person" name="contact_person" required className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="phone" className="block text-sm font-medium text-slate-700">
                  Phone *
                </label>
                <input id="phone" name="phone" required className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
              </div>
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-slate-700">
                  Email *
                </label>
                <input id="email" name="email" type="email" required className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
              </div>
              <div>
                <label htmlFor="student_count_estimate" className="block text-sm font-medium text-slate-700">
                  Number of Students *
                </label>
                <input id="student_count_estimate" name="student_count_estimate" type="number" min={1} required className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-800">Set School Portal Password *</span>
                <button
                  type="button"
                  onClick={handleGenerate}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1 text-xs font-semibold text-[var(--brand-green)] hover:bg-emerald-50"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>Generate Strong Password</span>
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="password" className="block text-xs font-medium text-slate-700">
                    Password (min 8 characters) *
                  </label>
                  <input
                    id="password"
                    name="password"
                    type={showPw ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="confirm_password" className="block text-xs font-medium text-slate-700">
                    Confirm Password *
                  </label>
                  <input
                    id="confirm_password"
                    name="confirm_password"
                    type={showPw ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-600">
                <input type="checkbox" checked={showPw} onChange={(e) => setShowPw(e.target.checked)} />
                <span>Show password</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={pending}
              className="w-full rounded-xl bg-[var(--brand-green)] px-5 py-3 text-sm font-semibold text-white hover:bg-[var(--brand-green-dark)] disabled:opacity-60"
            >
              {pending ? 'Submitting...' : 'Submit School Registration'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
