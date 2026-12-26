'use client';

import { useActionState, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, School, Sparkles, Eye, EyeOff } from 'lucide-react';
import { submitSchoolRegistrationAction, type SchoolRegState } from './actions';

export interface ProgramOption {
  id: string;
  title_en: string;
  program_type: string;
  base_fee: number;
  school_discount_pct: number;
}

const initialState: SchoolRegState = {};

function makeStrongPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '@#$%&*!?';
  const all = upper + lower + digits + symbols;
  const pick = (s: string) => s[Math.floor(Math.random() * s.length)];
  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  for (let i = 4; i < 12; i++) chars.push(pick(all));
  return chars.sort(() => Math.random() - 0.5).join('');
}

export function SchoolRegisterForm({ programs }: { programs: ProgramOption[] }) {
  const [state, dispatch, pending] = useActionState(submitSchoolRegistrationAction, initialState);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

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
            <h1 className="text-2xl font-extrabold text-slate-900">New School Registration</h1>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Register your school under KYCQRDC. Complete your school details, upload your school logo, create a strong password, and select a program to attend.
          </p>

          {state.success && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 space-y-3">
              <p className="font-semibold">{state.success}</p>
              {state.details && (
                <div className="rounded-lg border border-emerald-200 bg-white p-3 text-xs space-y-1 text-slate-700">
                  <p className="font-bold text-slate-900">Submitted School Registration Details:</p>
                  <p><strong>School Name:</strong> {state.details.name}</p>
                  {state.details.schoolType && <p><strong>School Type:</strong> {state.details.schoolType}</p>}
                  {state.details.schoolNumber && <p><strong>School Number:</strong> {state.details.schoolNumber}</p>}
                  {state.details.establishedDate && <p><strong>Established Date:</strong> {state.details.establishedDate}</p>}
                  <p><strong>Address:</strong> {state.details.address}</p>
                  <p><strong>Head of School:</strong> {state.details.headName}</p>
                  <p><strong>Contact Person:</strong> {state.details.contactPerson} ({state.details.phone})</p>
                  <p><strong>Estimated Students:</strong> {state.details.studentCount}</p>
                  <p><strong>Reason for Joining:</strong> {state.details.reasonForJoining}</p>
                  {state.details.programTitle && (
                    <p><strong>Program Selected:</strong> {state.details.programTitle} (Pending Admin Acceptance)</p>
                  )}
                </div>
              )}
              {state.credentials && (
                <div className="rounded-lg border border-emerald-300 bg-white p-3 text-xs space-y-1">
                  <p className="font-bold text-slate-900">School Portal Login Credentials (save these!):</p>
                  <p>
                    <span className="text-slate-500">Email / Gmail:</span>{' '}
                    <span className="font-mono font-semibold text-slate-900">{state.credentials.email}</span>
                  </p>
                  <p>
                    <span className="text-slate-500">Password:</span>{' '}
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
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="name" className="block text-sm font-medium text-slate-700">
                  School Name *
                </label>
                <input id="name" name="name" required className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
              </div>
              <div>
                <label htmlFor="logo" className="block text-sm font-medium text-slate-700">
                  School Logo / Badge (JPEG/PNG, max 2MB)
                </label>
                <input
                  id="logo"
                  name="logo"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="mt-1 block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-1.5 file:font-semibold file:text-[var(--brand-green)]"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="school_type" className="block text-sm font-medium text-slate-700">
                  School Category
                </label>
                <select id="school_type" name="school_type" className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm bg-white">
                  <option value="">Select...</option>
                  <option value="Islamiyya">Islamiyya</option>
                  <option value="Tahfiz">Tahfiz</option>
                  <option value="Nursery & Primary">Nursery &amp; Primary</option>
                  <option value="Secondary">Secondary</option>
                  <option value="Combined">Combined</option>
                </select>
              </div>
              <div>
                <label htmlFor="school_number" className="block text-sm font-medium text-slate-700">
                  School Number / Reg Code
                </label>
                <input id="school_number" name="school_number" className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
              </div>
              <div>
                <label htmlFor="established_date" className="block text-sm font-medium text-slate-700">
                  Date Established
                </label>
                <input id="established_date" name="established_date" type="date" className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
              </div>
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
                  Phone Number *
                </label>
                <input id="phone" name="phone" required className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
              </div>
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-slate-700">
                  Email / Gmail *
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

            <div>
              <label htmlFor="reason_for_joining" className="block text-sm font-medium text-slate-700">
                Reason for Joining KYCQRDC / About Your School *
              </label>
              <textarea
                id="reason_for_joining"
                name="reason_for_joining"
                rows={3}
                required
                className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="password" className="block text-sm font-medium text-slate-700">
                  Create a Strong Password *
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setPassword(makeStrongPassword());
                    setShowPassword(true);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-green)] hover:underline"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Generate Strong Password</span>
                </button>
              </div>
              <div className="relative mt-1">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 8 chars: Uppercase, lowercase, number & symbol"
                  className="block w-full rounded-xl border border-slate-300 px-3.5 py-2 pr-10 text-sm font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="program_id" className="block text-sm font-medium text-slate-700">
                Register a Program to Attend
              </label>
              <select
                id="program_id"
                name="program_id"
                className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm bg-white"
              >
                <option value="">Select a program (optional)...</option>
                {programs.map((p) => {
                  const discounted = Number(p.base_fee) * (1 - Number(p.school_discount_pct) / 100);
                  return (
                    <option key={p.id} value={p.id}>
                      {p.title_en} ({p.program_type.replace('_', ' ')}) — ₦{discounted.toLocaleString()} after {p.school_discount_pct}% discount
                    </option>
                  );
                })}
              </select>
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
