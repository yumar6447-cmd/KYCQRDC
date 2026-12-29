import { NextRequest, NextResponse } from 'next/server';
import { getMusabaqaScoreboard } from '@/lib/musabaqa/scoreboard';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ programId: string }> }
) {
  const { programId } = await context.params;
  const subjectId = request.nextUrl.searchParams.get('subjectId') ?? undefined;
  const data = await getMusabaqaScoreboard(programId, {
    includeUnpublishedRanks: false,
    subjectId,
  });

  if (!data.program) {
    return NextResponse.json({ error: 'Program not found' }, { status: 404 });
  }

  return NextResponse.json(data, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
