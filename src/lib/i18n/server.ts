import { cookies } from 'next/headers';
import { dictionaries, isRtl, type Locale } from './dictionaries';

export async function getLocaleContext() {
  const cookieStore = await cookies();
  const raw = cookieStore.get('kycqrdc_locale')?.value;
  const locale: Locale = raw === 'ha' || raw === 'ar' ? raw : 'en';

  return {
    locale,
    dict: dictionaries[locale],
    rtl: isRtl(locale),
  };
}
