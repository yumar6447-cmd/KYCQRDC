'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Menu, X, LogIn } from 'lucide-react';
import type { Dictionary, Locale } from '@/lib/i18n/dictionaries';
import { LanguageSwitcher } from './LanguageSwitcher';

export function Navbar({ dict, locale }: { dict: Dictionary; locale: Locale }) {
  const [open, setOpen] = useState(false);

  const links = [
    { href: '/', label: dict.nav.home },
    { href: '/about', label: dict.nav.about },
    { href: '/executives', label: dict.nav.executives },
    { href: '/programs', label: dict.nav.programs },
    { href: '/news', label: dict.nav.news },
    { href: '/media', label: dict.nav.media },
    { href: '/bye-law', label: dict.nav.byeLaw },
    { href: '/contact', label: dict.nav.contact },
    { href: '/apply', label: dict.nav.apply },
    { href: '/school-register', label: dict.nav.schoolRegister },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      {dict.reviewNotice && (
        <div className="bg-amber-50 px-4 py-1 text-center text-xs font-medium text-amber-900 border-b border-amber-200">
          {dict.reviewNotice}
        </div>
      )}
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 min-w-0">
          <Image
            src="/logo.png"
            alt="KYCQRDC Logo"
            width={40}
            height={40}
            className="h-10 w-10 shrink-0 rounded-full object-contain"
            priority
          />
          <div className="min-w-0">
            <span className="block text-sm font-bold tracking-tight text-[var(--brand-green)] sm:text-base">
              {dict.orgShort}
            </span>
            <span className="hidden truncate text-xs text-slate-500 md:block max-w-[240px]">
              {dict.orgFull}
            </span>
          </div>
        </Link>

        <nav className="hidden lg:flex items-center gap-5 text-sm font-medium text-slate-700">
          {links.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="hover:text-[var(--brand-green)] transition-colors whitespace-nowrap"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <LanguageSwitcher current={locale} />
          <Link
            href="/login"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand-green)] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[var(--brand-green-dark)] transition-colors"
          >
            <LogIn className="h-4 w-4" />
            <span>{dict.nav.login}</span>
          </Link>
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-700 lg:hidden"
            aria-label="Toggle navigation menu"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 lg:hidden">
          <div className="flex flex-col gap-2">
            {links.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                {item.label}
              </Link>
            ))}
            <div className="mt-2 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
              <Link
                href="/apply"
                onClick={() => setOpen(false)}
                className="rounded-lg border border-[var(--brand-green)] px-3 py-2 text-center text-sm font-semibold text-[var(--brand-green)]"
              >
                {dict.nav.apply}
              </Link>
              <Link
                href="/login"
                onClick={() => setOpen(false)}
                className="rounded-lg bg-[var(--brand-green)] px-3 py-2 text-center text-sm font-semibold text-white"
              >
                {dict.nav.login}
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
