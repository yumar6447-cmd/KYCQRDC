import Link from 'next/link';
import Image from 'next/image';
import { LogOut } from 'lucide-react';
import { signOutAction } from '@/app/login/actions';
import { PortalMenu } from '@/components/PortalMenu';
import { PortalHelpBar } from '@/components/PortalHelpBar';
import type { PortalMenuItem } from '@/lib/navigation/portal-menus';

export function PortalShell({
  title,
  roleBadge,
  userName,
  menuItems,
  children,
}: {
  title: string;
  roleBadge: string;
  userName: string;
  menuItems?: PortalMenuItem[];
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-gradient-to-b from-[#f3f7f4] to-[#f8fafc] flex flex-col">
      <div className="h-1 w-full bg-gradient-to-r from-[var(--brand-green)] via-[var(--brand-navy)] to-[var(--brand-red)]" />
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur shadow-2xs">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            {menuItems && menuItems.length > 0 && <PortalMenu items={menuItems} />}
            <Link href="/" className="shrink-0 rounded-full ring-2 ring-emerald-100 p-0.5">
              <Image src="/logo.png" alt="KYCQRDC" width={36} height={36} className="h-9 w-9 rounded-full" />
            </Link>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-base font-extrabold tracking-tight text-slate-900">{title}</h1>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-[var(--brand-green)] border border-emerald-200">
                  {roleBadge}
                </span>
              </div>
              <p className="truncate text-xs text-slate-500">{userName}</p>
            </div>
          </div>

          <form action={signOutAction}>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs hover:border-red-200 hover:bg-red-50 hover:text-red-700 transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          </form>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {menuItems && menuItems.length > 0 && (
          <PortalHelpBar
            roleKey={
              title.toLowerCase().includes('admin')
                ? 'admin'
                : title.toLowerCase().includes('executive')
                ? 'executive'
                : roleBadge.toLowerCase().includes('sch') || title.toLowerCase().includes('school')
                ? 'school'
                : 'member'
            }
          />
        )}
        {children}
      </main>
    </div>
  );
}
