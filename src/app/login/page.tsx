'use client';

import { useActionState, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Shield, Lock, ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { signInAction, verifyMfaAction, type LoginState, type PortalRole } from './actions';

const ROLES: { id: PortalRole; label: string }[] = [
  { id: 'member', label: 'Member' },
  { id: 'executive', label: 'Executive' },
  { id: 'school', label: 'School' },
  { id: 'super_admin', label: 'Super Admin' },
];

const initialState: LoginState = {};

export default function LoginPage() {
  const [role, setRole] = useState<PortalRole>('member');
  const [showPassword, setShowPassword] = useState(false);
  const [loginState, loginDispatch, loginPending] = useActionState(signInAction, initialState);
  const [mfaState, mfaDispatch, mfaPending] = useActionState(verifyMfaAction, initialState);

  const showMfa = loginState.requiresMfa || mfaState.requiresMfa;
  const factorId = mfaState.factorId ?? loginState.factorId ?? '';
  const error = showMfa ? mfaState.error : loginState.error;

  return (
    <div className="min-h-screen bg-[var(--surface-muted)] flex flex-col justify-center px-4 py-8">
      <div className="mx-auto w-full max-w-md">
        <Link
          href="/"
          className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[var(--brand-green)]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Home</span>
        </Link>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col items-center text-center">
            <Image src="/logo.png" alt="KYCQRDC Logo" width={64} height={64} className="h-16 w-16" />
            <h1 className="mt-3 text-xl font-bold text-slate-900">
              {showMfa ? 'Two-Step Verification' : 'KYCQRDC Portal Sign In'}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {showMfa
                ? 'Enter the 6-digit code from your authenticator app.'
                : 'Select your role and enter your credentials.'}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          {!showMfa ? (
            <form action={loginDispatch} className="mt-6 space-y-4">
              <input type="hidden" name="role" value={role} />
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="tablist">
                {ROLES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setRole(item.id)}
                    className={`rounded-lg border px-2 py-2 text-xs font-semibold transition-colors ${
                      role === item.id
                        ? 'border-[var(--brand-green)] bg-emerald-50 text-[var(--brand-green)]'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div>
                <label htmlFor="email" className="block text-sm font-medium text-slate-700">
                  {role === 'school'
                    ? 'School ID (e.g. KYCQRDC/SCH/001) or Email'
                    : role === 'member' || role === 'executive'
                    ? 'Member ID (e.g. KYCQRDC/MEM/001) or Email'
                    : 'Email Address'}
                </label>
                <input
                  id="email"
                  name="email"
                  type={role === 'super_admin' ? 'email' : 'text'}
                  required
                  autoComplete="username"
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[var(--brand-green)] focus:outline-none"
                  placeholder={
                    role === 'school'
                      ? 'KYCQRDC/SCH/001 or school@example.com'
                      : role === 'member' || role === 'executive'
                      ? 'KYCQRDC/MEM/001 or you@example.com'
                      : 'you@example.com'
                  }
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="password" className="block text-sm font-medium text-slate-700">
                    Password
                  </label>
                  <Link
                    href="/forgot-password"
                    className="text-xs font-semibold text-[var(--brand-green)] hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative mt-1">
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    className="block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pr-10 text-sm focus:border-[var(--brand-green)] focus:outline-none"
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loginPending}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-green)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--brand-green-dark)] disabled:opacity-60"
              >
                <Lock className="h-4 w-4" />
                <span>{loginPending ? 'Signing in...' : 'Sign In'}</span>
              </button>
            </form>
          ) : (
            <form action={mfaDispatch} className="mt-6 space-y-4">
              <input type="hidden" name="factorId" value={factorId} />
              <div>
                <label htmlFor="code" className="block text-sm font-medium text-slate-700">
                  Authenticator Code
                </label>
                <input
                  id="code"
                  name="code"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-center font-mono text-lg tracking-widest focus:border-[var(--brand-green)] focus:outline-none"
                  placeholder="000000"
                />
              </div>
              <button
                type="submit"
                disabled={mfaPending}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-green)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--brand-green-dark)] disabled:opacity-60"
              >
                <Shield className="h-4 w-4" />
                <span>{mfaPending ? 'Verifying...' : 'Verify & Continue'}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
