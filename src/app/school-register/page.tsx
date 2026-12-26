'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import { ArrowLeft, School } from 'lucide-react';
import { submitSchoolRegistrationAction, type SchoolRegState } from './actions';

const initialState: SchoolRegState = {};

export default function SchoolRegisterPage() {
  const [state, dispatch, pending] = useActionState(submitSchoolRegistrationAction, initialState);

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
            Registered schools receive a 30% discount on applicable program fees.
          </p>

          {state.success && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 space-y-2">
              <p>{state.success}</p>
              {state.credentials && (
                <div className="rounded-lg border border-emerald-300 bg-white p-3 text-xs space-y-1">
                  <p className="font-bold text-slate-900">School Portal Login Credentials (save these!):</p>
                  <p>
                    <span className="text-slate-500">Email / Gmail:</span>{' '}
                    <span className="font-mono font-semibold text-slate-900">{state.credentials.email}</span>
                  </p>
                  <p>
                    <span className="text-slate-500">Generated Strong Password:</span>{' '}
                    <span className="font-mono font-semibold text-slate-900">{state.credentials.password}</span>
                  </p>
                  <p className="text-amber-800 pt-1">
                    Note: You can sign in at /login under the School tab once Admin approves your registration.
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
