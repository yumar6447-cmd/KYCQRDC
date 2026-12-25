import { Suspense } from 'react';
import { getLocaleContext } from '@/lib/i18n/server';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import type { Dictionary, Locale } from '@/lib/i18n/dictionaries';

async function ShellInner({
  children,
}: {
  children: (ctx: { locale: Locale; dict: Dictionary; rtl: boolean }) => React.ReactNode;
}) {
  const ctx = await getLocaleContext();
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar dict={ctx.dict} locale={ctx.locale} />
      <main className="flex-1">{children(ctx)}</main>
      <Footer dict={ctx.dict} />
    </div>
  );
}

export function PublicPageShell({
  children,
}: {
  children: (ctx: { locale: Locale; dict: Dictionary; rtl: boolean }) => React.ReactNode;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <ShellInner>{children}</ShellInner>
    </Suspense>
  );
}
