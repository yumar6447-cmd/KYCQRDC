'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { BookOpen, CheckCircle2, FileWarning, Home } from 'lucide-react';

export function AgreementGate({
  title,
  body,
  version,
  children,
}: {
  title: string;
  body: string;
  version: string;
  children: React.ReactNode;
}) {
  const [status, setStatus] = useState<'pending' | 'agreed' | 'disagreed'>('pending');
  const [scrolledToEnd, setScrolledToEnd] = useState(false);
  const [checked, setChecked] = useState(false);
  const boxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    if (el.scrollHeight <= el.clientHeight + 4) {
      const t = setTimeout(() => setScrolledToEnd(true), 0);
      return () => clearTimeout(t);
    }
  }, [body]);

  function handleScroll() {
    const el = boxRef.current;
    if (!el) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 8) {
      setScrolledToEnd(true);
    }
  }

  if (status === 'agreed') {
    return <>{children}</>;
  }

  if (status === 'disagreed') {
    return (
      <div className="rounded-2xl border border-red-200 bg-white p-6 shadow-xs sm:p-8 space-y-4 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
          <FileWarning className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-bold text-slate-900">Registration Stopped</h2>
        <p className="text-sm text-slate-700">
          Your registration has been stopped because you did not accept the agreement.
        </p>
        <div className="pt-2">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--brand-green)] px-5 py-2.5 text-sm font-semibold text-white"
          >
            <Home className="h-4 w-4" />
            <span>Return Home</span>
          </Link>
        </div>
      </div>
    );
  }

  const canChoose = scrolledToEnd && checked;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="inline-block rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-[var(--brand-green)] border border-emerald-200">
            Agreement Version {version}
          </span>
          <h2 className="mt-2 text-lg font-extrabold text-slate-900">{title}</h2>
        </div>
        <Link
          href="/bye-law"
          target="_blank"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-[var(--brand-green)] hover:bg-emerald-50"
        >
          <BookOpen className="h-3.5 w-3.5" />
          <span>Read Full Bye-Law</span>
        </Link>
      </div>

      <div
        ref={boxRef}
        onScroll={handleScroll}
        className="max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700 whitespace-pre-line leading-relaxed"
      >
        {body}
      </div>

      {!scrolledToEnd && (
        <p className="text-xs font-medium text-amber-700">
          Please scroll to the end of the agreement above to unlock the buttons.
        </p>
      )}

      <label className="flex items-start gap-2.5 text-sm text-slate-800 cursor-pointer">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => setChecked(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[var(--brand-green)]"
        />
        <span>I have read and understood this agreement</span>
      </label>

      <div className="flex flex-wrap items-center gap-3 pt-2">
        <button
          type="button"
          disabled={!canChoose}
          onClick={() => setStatus('agreed')}
          className="inline-flex items-center gap-2 rounded-xl bg-[var(--brand-green)] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-40 hover:bg-[var(--brand-green-dark)] transition-colors"
        >
          <CheckCircle2 className="h-4 w-4" />
          <span>Agree &amp; Continue</span>
        </button>
        <button
          type="button"
          disabled={!canChoose}
          onClick={() => setStatus('disagreed')}
          className="rounded-xl border border-red-200 bg-red-50 px-5 py-2.5 text-sm font-semibold text-red-700 disabled:opacity-40 hover:bg-red-100 transition-colors"
        >
          Disagree
        </button>
      </div>
    </div>
  );
}
