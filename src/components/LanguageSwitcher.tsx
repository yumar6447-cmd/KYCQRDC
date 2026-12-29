'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Globe } from 'lucide-react';
import type { Locale } from '@/lib/i18n/dictionaries';

const CORE_LOCALES: { code: Locale; label: string }[] = [
  { code: 'en', label: 'EN' },
  { code: 'ha', label: 'HA' },
  { code: 'ar', label: 'AR' },
];

const WORLD_LANGUAGES: { code: string; name: string; rtl?: boolean }[] = [
  { code: 'af', name: 'Afrikaans' },
  { code: 'sq', name: 'Albanian' },
  { code: 'am', name: 'Amharic' },
  { code: 'ar', name: 'Arabic (العربية)', rtl: true },
  { code: 'hy', name: 'Armenian' },
  { code: 'az', name: 'Azerbaijani' },
  { code: 'eu', name: 'Basque' },
  { code: 'be', name: 'Belarusian' },
  { code: 'bn', name: 'Bengali' },
  { code: 'bs', name: 'Bosnian' },
  { code: 'bg', name: 'Bulgarian' },
  { code: 'ca', name: 'Catalan' },
  { code: 'zh-CN', name: 'Chinese (Simplified)' },
  { code: 'zh-TW', name: 'Chinese (Traditional)' },
  { code: 'hr', name: 'Croatian' },
  { code: 'cs', name: 'Czech' },
  { code: 'da', name: 'Danish' },
  { code: 'nl', name: 'Dutch' },
  { code: 'en', name: 'English' },
  { code: 'et', name: 'Estonian' },
  { code: 'tl', name: 'Filipino' },
  { code: 'fi', name: 'Finnish' },
  { code: 'fr', name: 'French' },
  { code: 'gl', name: 'Galician' },
  { code: 'ka', name: 'Georgian' },
  { code: 'de', name: 'German' },
  { code: 'el', name: 'Greek' },
  { code: 'gu', name: 'Gujarati' },
  { code: 'ha', name: 'Hausa' },
  { code: 'iw', name: 'Hebrew', rtl: true },
  { code: 'hi', name: 'Hindi' },
  { code: 'hu', name: 'Hungarian' },
  { code: 'is', name: 'Icelandic' },
  { code: 'ig', name: 'Igbo' },
  { code: 'id', name: 'Indonesian' },
  { code: 'ga', name: 'Irish' },
  { code: 'it', name: 'Italian' },
  { code: 'ja', name: 'Japanese' },
  { code: 'kn', name: 'Kannada' },
  { code: 'kk', name: 'Kazakh' },
  { code: 'km', name: 'Khmer' },
  { code: 'rw', name: 'Kinyarwanda' },
  { code: 'ko', name: 'Korean' },
  { code: 'ku', name: 'Kurdish' },
  { code: 'ky', name: 'Kyrgyz' },
  { code: 'lo', name: 'Lao' },
  { code: 'lv', name: 'Latvian' },
  { code: 'lt', name: 'Lithuanian' },
  { code: 'mk', name: 'Macedonian' },
  { code: 'ms', name: 'Malay' },
  { code: 'ml', name: 'Malayalam' },
  { code: 'mt', name: 'Maltese' },
  { code: 'mr', name: 'Marathi' },
  { code: 'mn', name: 'Mongolian' },
  { code: 'my', name: 'Myanmar (Burmese)' },
  { code: 'ne', name: 'Nepali' },
  { code: 'no', name: 'Norwegian' },
  { code: 'ps', name: 'Pashto', rtl: true },
  { code: 'fa', name: 'Persian (فارسی)', rtl: true },
  { code: 'pl', name: 'Polish' },
  { code: 'pt', name: 'Portuguese' },
  { code: 'pa', name: 'Punjabi' },
  { code: 'ro', name: 'Romanian' },
  { code: 'ru', name: 'Russian' },
  { code: 'sr', name: 'Serbian' },
  { code: 'sd', name: 'Sindhi', rtl: true },
  { code: 'si', name: 'Sinhala' },
  { code: 'sk', name: 'Slovak' },
  { code: 'sl', name: 'Slovenian' },
  { code: 'so', name: 'Somali' },
  { code: 'es', name: 'Spanish' },
  { code: 'sw', name: 'Swahili' },
  { code: 'sv', name: 'Swedish' },
  { code: 'tg', name: 'Tajik' },
  { code: 'ta', name: 'Tamil' },
  { code: 'te', name: 'Telugu' },
  { code: 'th', name: 'Thai' },
  { code: 'tr', name: 'Turkish' },
  { code: 'uk', name: 'Ukrainian' },
  { code: 'ur', name: 'Urdu (اردو)', rtl: true },
  { code: 'uz', name: 'Uzbek' },
  { code: 'vi', name: 'Vietnamese' },
  { code: 'cy', name: 'Welsh' },
  { code: 'xh', name: 'Xhosa' },
  { code: 'yo', name: 'Yoruba' },
  { code: 'zu', name: 'Zulu' },
];

declare global {
  interface Window {
    googleTranslateElementInit?: () => void;
    google?: {
      translate?: {
        TranslateElement: new (
          opts: { pageLanguage: string; autoDisplay: boolean },
          id: string
        ) => unknown;
      };
    };
  }
}

function applyLocaleToDocument(next: Locale) {
  document.cookie = `kycqrdc_locale=${next}; path=/; max-age=31536000; SameSite=Lax`;
  document.cookie = `googtrans=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
  document.documentElement.lang = next;
  document.documentElement.dir = next === 'ar' ? 'rtl' : 'ltr';
}

export function LanguageSwitcher({ current }: { current: Locale }) {
  const router = useRouter();
  const [worldLang, setWorldLang] = useState<string>(current);

  useEffect(() => {
    if (document.getElementById('google-translate-script')) return;
    window.googleTranslateElementInit = () => {
      if (window.google?.translate?.TranslateElement) {
        new window.google.translate.TranslateElement(
          { pageLanguage: 'en', autoDisplay: false },
          'google_translate_element'
        );
      }
    };
    const script = document.createElement('script');
    script.id = 'google-translate-script';
    script.src = '//translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
    script.async = true;
    document.body.appendChild(script);
  }, []);

  function selectCoreLocale(next: Locale) {
    setWorldLang(next);
    applyLocaleToDocument(next);
    router.refresh();
  }

  function selectWorldLanguage(code: string) {
    setWorldLang(code);
    if (code === 'en' || code === 'ha' || code === 'ar') {
      selectCoreLocale(code);
      return;
    }

    const langObj = WORLD_LANGUAGES.find((l) => l.code === code);
    document.cookie = `kycqrdc_locale=en; path=/; max-age=31536000; SameSite=Lax`;
    document.cookie = `googtrans=/en/${code}; path=/; max-age=31536000; SameSite=Lax`;
    document.documentElement.lang = code;
    document.documentElement.dir = langObj?.rtl ? 'rtl' : 'ltr';

    const combo = document.querySelector<HTMLSelectElement>('.goog-te-combo');
    if (combo) {
      combo.value = code;
      combo.dispatchEvent(new Event('change'));
    } else {
      window.location.reload();
    }
  }

  return (
    <div className="flex items-center gap-1.5">
      <div id="google_translate_element" className="hidden" />
      <div
        className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-medium"
        role="group"
        aria-label="Core language selector"
      >
        {CORE_LOCALES.map((loc) => (
          <button
            key={loc.code}
            type="button"
            onClick={() => selectCoreLocale(loc.code)}
            className={`rounded-md px-2 py-1 transition-colors ${
              worldLang === loc.code
                ? 'bg-[var(--brand-green)] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {loc.label}
          </button>
        ))}
      </div>

      <div className="relative hidden sm:inline-flex items-center">
        <Globe className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-slate-400" />
        <select
          aria-label="All World Languages"
          value={worldLang}
          onChange={(e) => selectWorldLanguage(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white pl-7 pr-2 py-1 text-xs font-medium text-slate-700 hover:border-slate-300 focus:outline-none max-w-[130px]"
        >
          {WORLD_LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.name}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
