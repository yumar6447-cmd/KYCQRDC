'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import { MapPin, Send, ArrowLeft } from 'lucide-react';
import { submitContactAction, type ContactState } from './actions';

const initialState: ContactState = {};

export default function ContactPage() {
  const [state, dispatch, pending] = useActionState(submitContactAction, initialState);

  return (
    <div className="min-h-screen bg-[var(--surface-muted)] px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-3xl space-y-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[var(--brand-green)]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Home</span>
        </Link>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
          <h1 className="text-2xl font-extrabold text-slate-900">Contact KYCQRDC</h1>
          <p className="mt-2 inline-flex items-center gap-2 text-sm text-slate-600">
            <MapPin className="h-4 w-4 text-[var(--brand-red)]" />
            <span>Sarki Magaji Road, Kadaure New Millennium City, Kaduna</span>
          </p>

          {state.success && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
              {state.success}
            </div>
          )}
          {state.error && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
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
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[var(--brand-green)] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-slate-700">
                  Email *
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[var(--brand-green)] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="phone" className="block text-sm font-medium text-slate-700">
                  Phone Number
                </label>
                <input
                  id="phone"
                  name="phone"
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[var(--brand-green)] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="subject" className="block text-sm font-medium text-slate-700">
                  Subject *
                </label>
                <input
                  id="subject"
                  name="subject"
                  required
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[var(--brand-green)] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="message" className="block text-sm font-medium text-slate-700">
                Message *
              </label>
              <textarea
                id="message"
                name="message"
                rows={4}
                required
                className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[var(--brand-green)] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={pending}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--brand-green)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--brand-green-dark)] disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              <span>{pending ? 'Sending...' : 'Send Message'}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
