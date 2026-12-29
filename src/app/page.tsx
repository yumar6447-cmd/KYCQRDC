import { Suspense } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ShieldCheck, BookOpen, Users, School, ArrowRight } from 'lucide-react';
import { getLocaleContext } from '@/lib/i18n/server';
import { getSiteContentOverrides, getHomeListOverrides, getPublishedPrograms } from '@/lib/data/public';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';

async function HomeContent() {
  const [{ locale, dict }, overrides, listOverrides, publishedPrograms] = await Promise.all([
    getLocaleContext(),
    getSiteContentOverrides(),
    getHomeListOverrides(),
    getPublishedPrograms(),
  ]);
  const heroTitle = locale === 'en' && overrides.site_hero_title ? overrides.site_hero_title : dict.hero.title;
  const heroSubtitle = locale === 'en' && overrides.site_hero_subtitle ? overrides.site_hero_subtitle : dict.hero.subtitle;
  const objectivesList = listOverrides.objectives ?? dict.objectives.items;
  const activitiesList = listOverrides.activities ?? dict.activities.list;

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar dict={dict} locale={locale} />

      <main className="flex-1">
        <section className="relative overflow-hidden border-b border-slate-200 bg-gradient-to-br from-white via-[#f3f9f5] to-white">
          <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:items-center lg:py-16">
            <div className="lg:col-span-7 space-y-5">
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-[var(--brand-green)]">
                <ShieldCheck className="h-3.5 w-3.5" />
                {dict.hero.badge}
              </span>
              <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl lg:text-5xl leading-tight">
                {heroTitle}
              </h1>
              <p className="max-w-2xl text-base text-slate-600 sm:text-lg">
                {heroSubtitle}
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <Link
                  href="/apply"
                  className="inline-flex items-center gap-2 rounded-xl bg-[var(--brand-green)] px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[var(--brand-green-dark)] transition-colors"
                >
                  <span>{dict.hero.ctaApply}</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/school-register"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
                >
                  <School className="h-4 w-4 text-[var(--brand-red)]" />
                  <span>{dict.hero.ctaSchool}</span>
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-3 text-sm font-semibold text-[var(--brand-green)] hover:bg-emerald-100 transition-colors"
                >
                  <span>{dict.hero.ctaLogin}</span>
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5 flex justify-center">
              <div className="relative rounded-3xl border border-emerald-100 bg-white p-8 shadow-sm">
                <Image
                  src="/logo.png"
                  alt="KYCQRDC Official Emblem"
                  width={260}
                  height={260}
                  className="mx-auto h-48 w-48 sm:h-60 sm:w-60 object-contain"
                  priority
                />
                <div className="mt-4 text-center">
                  <p className="text-sm font-bold text-[var(--brand-navy)]">{dict.orgShort}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{dict.address}</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <div className="grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex items-center gap-2.5 text-[var(--brand-green)]">
                <Users className="h-5 w-5" />
                <h2 className="text-lg font-bold text-slate-900">{dict.objectives.title}</h2>
              </div>
              <ul className="mt-4 space-y-3 text-sm text-slate-700">
                {objectivesList.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[var(--brand-red)]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex items-center gap-2.5 text-[var(--brand-green)]">
                <BookOpen className="h-5 w-5" />
                <h2 className="text-lg font-bold text-slate-900">{dict.activities.title}</h2>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {activitiesList.map((act) => (
                  <span
                    key={act}
                    className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-sm font-medium text-[var(--brand-green)]"
                  >
                    {act}
                  </span>
                ))}
              </div>
              {publishedPrograms.length > 0 && (
                <div className="mt-5 border-t border-slate-100 pt-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Published Programs &amp; Projects
                    </h3>
                    <Link href="/programs" className="text-xs font-semibold text-[var(--brand-green)] hover:underline">
                      View All →
                    </Link>
                  </div>
                  <div className="space-y-1.5">
                    {publishedPrograms.slice(0, 4).map((prog) => (
                      <Link
                        key={prog.id}
                        href="/programs"
                        className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs hover:border-emerald-200"
                      >
                        <span className="font-semibold text-slate-900">{prog.title_en}</span>
                        <span className="uppercase text-[10px] font-bold text-[var(--brand-green)]">
                          {prog.program_type.replace('_', ' ')}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      </main>

      <Footer dict={dict} />
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <HomeContent />
    </Suspense>
  );
}
