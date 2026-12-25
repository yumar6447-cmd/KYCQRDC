import Link from 'next/link';
import Image from 'next/image';
import { LogOut } from 'lucide-react';
import { signOutAction } from '@/app/login/actions';

export function PortalShell({
  title,
  roleBadge,
  userName,
  children,
}: {
  title: string;
  roleBadge: string;
  userName: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[var(--surface-muted)] flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/" className="shrink-0">
              <Image src="/logo.png" alt="KYCQRDC" width={36} height={36} className="h-9 w-9" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-base font-bold text-slate-900">{title}</h1>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-[var(--brand-green)] border border-emerald-200">
                  {roleBadge}
                </span>
              </div>
              <p className="truncate text-xs text-slate-500">{userName}</p>
            </div>
          </div>

          <form action={signOutAction}>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          </form>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
