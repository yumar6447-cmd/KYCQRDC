'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';
import type { PortalMenuItem } from '@/lib/navigation/portal-menus';

export function PortalMenu({ items }: { items: PortalMenuItem[] }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();

  return (
    <>
      {/* Mobile Menu Toggle */}
      <div className="lg:hidden mb-4">
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className="inline-flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 shadow-2xs"
        >
          <span>Portal Menu</span>
          {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>

        {mobileOpen && (
          <nav className="mt-2 rounded-2xl border border-slate-200 bg-white p-2 space-y-1 shadow-xs">
            {items.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`block rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[var(--brand-green)] text-white'
                      : 'text-slate-700 hover:bg-emerald-50 hover:text-[var(--brand-green)]'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        )}
      </div>

      {/* Desktop Sidebar Menu */}
      <aside className="hidden lg:block w-64 shrink-0">
        <nav className="sticky top-20 rounded-2xl border border-slate-200 bg-white p-3 space-y-1 shadow-2xs">
          <p className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Menu
          </p>
          {items.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`block rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[var(--brand-green)] text-white'
                    : 'text-slate-700 hover:bg-emerald-50 hover:text-[var(--brand-green)]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </aside>
    </>
  );
}
