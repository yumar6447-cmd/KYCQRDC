import { Suspense } from 'react';
import Link from 'next/link';
import { connection } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { ApplicantInterviewClient } from './ApplicantInterviewClient';

async function ApplicantInterviewContent({
  paramsPromise,
}: {
  paramsPromise: Promise<{ token: string }>;
}) {
  const { token } = await paramsPromise;
  await connection();
  const admin = createAdminClient();

  if (!admin) {
    return (
      <div className="min-h-screen bg-[var(--surface-muted)] flex items-center justify-center p-6">
        <p className="text-sm text-slate-600">Service unavailable.</p>
      </div>
    );
  }

  // Explicitly select only applicant-safe columns (NEVER outcome or outcome_notes)
  const { data: interview } = await admin
    .from('member_interviews')
    .select(
      'applicant_token, scheduled_at, venue_or_link, is_online, what_to_bring, contact_person, contact_phone, applicant_response, status, member_applications ( full_name )'
    )
    .eq('applicant_token', token)
    .maybeSingle();

  if (!interview) {
    return (
      <div className="min-h-screen bg-[var(--surface-muted)] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-6 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-800">Interview invitation not found.</p>
          <Link href="/" className="inline-block text-xs font-semibold text-[var(--brand-green)] underline">
            Return Home
          </Link>
        </div>
      </div>
    );
  }

  const app = interview.member_applications as { full_name?: string } | null;

  return (
    <div className="min-h-screen bg-[var(--surface-muted)] px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-xl space-y-4">
        <Link href="/" className="text-xs font-semibold text-[var(--brand-green)] hover:underline">
          ← Return Home
        </Link>
        <ApplicantInterviewClient
          token={interview.applicant_token}
          applicantName={app?.full_name ?? 'Applicant'}
          scheduledAt={interview.scheduled_at}
          venueOrLink={interview.venue_or_link}
          isOnline={Boolean(interview.is_online)}
          whatToBring={interview.what_to_bring ?? null}
          contactPerson={interview.contact_person ?? null}
          contactPhone={interview.contact_phone ?? null}
          currentResponse={interview.applicant_response}
          status={interview.status}
        />
      </div>
    </div>
  );
}

export default function ApplicantInterviewPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-muted)]" />}>
      <ApplicantInterviewContent paramsPromise={params} />
    </Suspense>
  );
}
