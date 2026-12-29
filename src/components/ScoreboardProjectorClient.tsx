'use client';

import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import { Maximize2, Minimize2, RefreshCw } from 'lucide-react';
import type { ScoreboardPayload } from '@/lib/musabaqa/scoreboard';

export function ScoreboardProjectorClient({
  programId,
  initialData,
  initialLocale,
}: {
  programId: string;
  initialData: ScoreboardPayload;
  initialLocale: 'en' | 'ha';
}) {
  const [data, setData] = useState<ScoreboardPayload>(initialData);
  const [subjectId, setSubjectId] = useState<string>('');
  const [lang, setLang] = useState<'en' | 'ha'>(initialLocale);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const url = subjectId
        ? `/api/scoreboard/${programId}?subjectId=${encodeURIComponent(subjectId)}`
        : `/api/scoreboard/${programId}`;
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) return;
      const json = (await res.json()) as ScoreboardPayload;
      setData(json);
    } catch {
      // ignore transient slow-network errors
    }
  }, [programId, subjectId]);

  useEffect(() => {
    const id = setInterval(() => {
      void refresh();
    }, 10000);
    return () => clearInterval(id);
  }, [refresh]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void refresh();
    }, 0);
    return () => clearTimeout(timer);
  }, [subjectId, refresh]);

  async function toggleFullscreen() {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
      setIsFullscreen(true);
    } else {
      await document.exitFullscreen();
      setIsFullscreen(false);
    }
  }

  const isHa = lang === 'ha';
  const released = Boolean(data.program?.rankings_released);

  return (
    <div className="min-h-screen bg-slate-950 text-white p-4 sm:p-8 flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <Image src="/logo.png" alt="KYCQRDC" width={48} height={48} className="h-12 w-12 rounded-full bg-white p-0.5" />
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-400">
              KYCQRDC · {isHa ? 'Sakamon Musabaqa Kai Tsaye' : 'Live Musabaqa Scoreboard'}
            </p>
            <h1 className="text-xl sm:text-3xl font-extrabold">{data.program?.title_en}</h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
          >
            <option value="">{isHa ? 'Duka Rukunai' : 'All Categories'}</option>
            {data.subjects.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setLang((l) => (l === 'en' ? 'ha' : 'en'))}
            className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold hover:bg-slate-800"
          >
            {lang === 'en' ? 'Hausa' : 'English'}
          </button>

          <button
            type="button"
            onClick={() => void refresh()}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{isHa ? 'Sabunta' : 'Refresh'}</span>
          </button>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            <span>{isFullscreen ? (isHa ? 'Fita' : 'Exit Fullscreen') : isHa ? 'Fadin allo' : 'Projector Fullscreen'}</span>
          </button>
        </div>
      </header>

      {!released && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 px-5 py-3 text-sm font-semibold text-amber-300">
          {isHa
            ? 'An boye matsayin masu nasara har sai Shugaba ya saki sakamakon.'
            : 'Rankings are hidden until Super Admin releases the official results.'}
        </div>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/70">
        <table className="w-full text-left text-sm sm:text-base">
          <thead className="border-b border-slate-800 bg-slate-900 text-xs uppercase tracking-wider text-slate-400">
            <tr>
              <th className="px-5 py-4">{isHa ? 'Matsayi' : 'Rank'}</th>
              <th className="px-5 py-4">{isHa ? 'Dalibi' : 'Participant'}</th>
              <th className="px-5 py-4">{isHa ? 'Makaranta' : 'School'}</th>
              <th className="px-5 py-4">{isHa ? 'Rukuni' : 'Category'}</th>
              <th className="px-5 py-4 text-right">{isHa ? 'Jimlar Maki' : 'Total Score'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {data.rows.map((r) => (
              <tr key={r.studentId} className="hover:bg-slate-800/40">
                <td className="px-5 py-4 font-extrabold text-emerald-400">
                  {released && r.rank ? `#${r.rank}` : '—'}
                </td>
                <td className="px-5 py-4 font-bold">{r.studentName}</td>
                <td className="px-5 py-4 text-slate-300">{r.schoolName}</td>
                <td className="px-5 py-4 text-slate-300">{r.subjectName}</td>
                <td className="px-5 py-4 text-right font-extrabold text-emerald-300">
                  {released ? r.totalScore : '•••'}
                </td>
              </tr>
            ))}
            {data.rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-5 py-10 text-center text-slate-400">
                  {isHa ? 'Babu sakamako tukuna.' : 'No participants scored yet.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
