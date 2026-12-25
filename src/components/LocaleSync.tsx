'use client';

import { useEffect } from 'react';

export function LocaleSync() {
  useEffect(() => {
    const match = document.cookie.match(/(?:^|;\s*)kycqrdc_locale=(en|ha|ar)/);
    const locale = match ? match[1] : 'en';
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
  }, []);

  return null;
}
