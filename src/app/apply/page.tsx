import { Suspense } from 'react';
import Link from 'next/link';
import { connection } from 'next/server';
import { Lock } from 'lucide-react';
import { createAgreementToken } from '@/lib/auth/agreement';
import { checkMemberRegistrationAvailability, getAgreementConfig } from '@/lib/registration/controls';
import { ApplyForm } from './ApplyForm';

async function ApplyContent() {
  await connection();
  const [availability, agreement] = await Promise.all([
    checkMemberRegistrationAvailability(),
    getAgreementConfig('member'),
  ]);

  if (!availability.allowed) {
    return (
      <div className="min-h-screen bg-[var(--surface-muted)] px-4 py-12 flex items-center justify-center">
        <div className="max-w-md w-full rounded-2xl border border-amber-200 bg-white p-8 text-center space-y-4 shadow-xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">Member Registration Closed</h1>
          <p className="text-sm text-slate-600">{availability.reason}</p>
          <Link
            href="/"
            className="inline-block rounded-xl bg-[var(--brand-green)] px-5 py-2.5 text-sm font-semibold text-white"
          >
            Return Home
          </Link>
        </div>
      </div>
    );
  }

  const token = createAgreementToken('member', agreement.version, new Date().toISOString());

  return (
    <ApplyForm
      agreementTitle={agreement.title}
      agreementBody={agreement.body}
      agreementVersion={agreement.version}
      agreementToken={token}
    />
  );
}

export default function ApplyPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <ApplyContent />
    </Suspense>
  );
}
