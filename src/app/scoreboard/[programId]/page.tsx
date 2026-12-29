import { Suspense } from 'react';
import { connection } from 'next/server';
import { getLocaleContext } from '@/lib/i18n/server';
import { getMusabaqaScoreboard } from '@/lib/musabaqa/scoreboard';
import { ScoreboardProjectorClient } from '@/components/ScoreboardProjectorClient';

async function ScoreboardContent({ programId }: { programId: string }) {
  await connection();
  const [{ locale }, initialData] = await Promise.all([
    getLocaleContext(),
    getMusabaqaScoreboard(programId, { includeUnpublishedRanks: false }),
  ]);

  if (!initialData.program) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <p className="text-sm text-slate-300">Program scoreboard not found.</p>
      </div>
    );
  }

  return (
    <ScoreboardProjectorClient
      programId={programId}
      initialData={initialData}
      initialLocale={locale === 'ha' ? 'ha' : 'en'}
    />
  );
}

export default async function ScoreboardPage({
  params,
}: {
  params: Promise<{ programId: string }>;
}) {
  const { programId } = await params;
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-950" />}>
      <ScoreboardContent programId={programId} />
    </Suspense>
  );
}
