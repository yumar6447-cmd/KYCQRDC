'use client';

import { useRouter } from 'next/navigation';
import type { Locale } from '@/lib/i18n/dictionaries';

const LOCALES: { code: Locale; label: string }[] = [
  { code: 'en', label: 'EN' },
  { code: 'ha', label: 'HA' },
  { code: 'ar', label: 'AR' },
];

function applyLocaleToDocument(next: Locale) {
  document.cookie = `kycqrdc_locale=${next}; path=/; max-age=31536000; SameSite=Lax`;
  document.documentElement.lang = next;
  document.documentElement.dir = next === 'ar' ? 'rtl' : 'ltr';
}

export function LanguageSwitcher({ current }: { current: Locale }) {
  const router = useRouter();

  function selectLocale(next: Locale) {
    applyLocaleToDocument(next);
    router.refresh();
  }

  return (
    <div
      className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-medium"
      role="group"
      aria-label="Language selector"
    >
      {LOCALES.map((loc) => (
        <button
          key={loc.code}
          type="button"
          onClick={() => selectLocale(loc.code)}
          className={`rounded-md px-2 py-1 transition-colors ${
            current === loc.code
              ? 'bg-[var(--brand-green)] text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          {loc.label}
        </button>
      ))}
    </div>
  );
}
