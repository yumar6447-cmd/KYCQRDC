'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck, KeyRound } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

export default function AdminSecurityPage() {
  const router = useRouter();
  const initialized = useRef(false);
  const [qrSvg, setQrSvg] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [factorId, setFactorId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    async function init() {
      const supabase = createClient();
      const { data: factors, error: listErr } = await supabase.auth.mfa.listFactors();
      if (listErr) {
        setError(listErr.message);
        return;
      }

      const verified = factors?.totp?.find((f) => f.status === 'verified');
      if (verified) {
        setFactorId(verified.id);
        setStatus('2FA is enrolled. Enter your authenticator code to elevate this session.');
        return;
      }

      // Clean up any stale unverified TOTP factors before enrolling a fresh one
      const unverified = (factors?.totp ?? []).filter((f) => f.status !== 'verified');
      for (const f of unverified) {
        await supabase.auth.mfa.unenroll({ factorId: f.id });
      }

      const { data: enrolled, error: enrollErr } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: `KYCQRDC Super Admin TOTP ${Date.now()}`,
      });

      if (enrollErr || !enrolled) {
        setError(enrollErr?.message ?? 'Could not initialize 2FA enrollment.');
        return;
      }

      setFactorId(enrolled.id);
      setQrSvg(enrolled.totp.qr_code);
      setSecret(enrolled.totp.secret);
    }

    init();
  }, []);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    if (!factorId) {
      setError('2FA setup is not initialized yet. Please reload the page.');
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      const supabase = createClient();
      const { data: challenge, error: chErr } = await supabase.auth.mfa.challenge({ factorId });
      if (chErr || !challenge) {
        setError(chErr?.message ?? 'Failed to create 2FA challenge.');
        return;
      }

      const { error: verErr } = await supabase.auth.mfa.verify({
        factorId,
        challengeId: challenge.id,
        code: code.trim(),
      });

      if (verErr) {
        setError('Invalid 6-digit code. Please check your authenticator app and try again.');
        return;
      }

      router.push('/admin');
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--surface-muted)] flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-center gap-2.5 text-[var(--brand-green)]">
          <ShieldCheck className="h-6 w-6" />
          <h1 className="text-lg font-bold text-slate-900">Super Admin Two-Step Verification</h1>
        </div>
        <p className="mt-2 text-sm text-slate-600">
          Super Admin accounts require two-step verification (TOTP) before accessing system controls.
        </p>

        {status && (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            {status}
          </div>
        )}
        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {qrSvg && (
          <div className="mt-5 flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div
              className="h-44 w-44 bg-white p-2 rounded-lg"
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
            {secret && (
              <p className="mt-3 text-xs text-slate-500 break-all text-center">
                Manual key: <span className="font-mono font-semibold text-slate-800">{secret}</span>
              </p>
            )}
          </div>
        )}

        <form onSubmit={handleVerify} className="mt-5 space-y-4">
          <div>
            <label htmlFor="totp-code" className="block text-sm font-medium text-slate-700">
              6-Digit Authenticator Code
            </label>
            <input
              id="totp-code"
              type="text"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-center font-mono text-lg tracking-widest focus:border-[var(--brand-green)] focus:outline-none"
              placeholder="000000"
            />
          </div>
          <button
            type="submit"
            disabled={!factorId || submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand-green)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--brand-green-dark)] disabled:opacity-60"
          >
            <KeyRound className="h-4 w-4" />
            <span>{submitting ? 'Verifying...' : 'Verify & Open Super Admin'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
