'use client';

import { useState } from 'react';
import Link from 'next/link';
import { HelpCircle, LifeBuoy, X } from 'lucide-react';

const PORTAL_GUIDES: Record<
  string,
  { enTitle: string; haTitle: string; enSteps: string[]; haSteps: string[] }
> = {
  admin: {
    enTitle: 'Super Admin Quick Guide',
    haTitle: 'Jagorar Super Admin',
    enSteps: [
      'Use the Menu (☰) at the top left to switch between Members, Schools, Programs, Accounts, Governance, and Settings.',
      'Approve pending members and schools only after verifying uploaded payment receipts.',
      'Use Settings → Automatic Backups to save snapshots or verify/restore JSON backups safely.',
    ],
    haSteps: [
      'Yi amfani da Menu (☰) a sama gefen hagu don shiga Mambobi, Makarantu, Shirye-shirye, Lissafi, da Saituna.',
      'Amince da sabbin mambobi da makarantu bayan an tabbatar da rasidin biyan kudi.',
      'Yi amfani da Saituna → Ajiyar Bayanai (Backups) don adanawa ko dawo da bayanai cikin tsaro.',
    ],
  },
  executive: {
    enTitle: 'Executive Portal Quick Guide',
    haTitle: 'Jagorar Shugabanni (Executive)',
    enSteps: [
      'Open the Menu (☰) to view your Profile, Accounts, Meetings, Requests, Voting, and Certificates.',
      'Check your assigned tasks and submit your monthly or annual reports from your dashboard.',
      'If assigned to a Sub-Committee or Musabaqa judging, those sections appear automatically in your Menu.',
    ],
    haSteps: [
      'Bude Menu (☰) don ganin Bayananka, Lissafi, Taruka, Bukatu, Zabe, da Takardun Shaida.',
      'Duba ayyukan da aka ba ka kuma ka aika rahotannin wata ko shekara daga shafinka.',
      'Idan kana cikin karamin kwamiti ko alkalancin Musabaqa, za ka gan su a cikin Menu.',
    ],
  },
  member: {
    enTitle: 'Member Portal Quick Guide',
    haTitle: 'Jagorar Mambobi',
    enSteps: [
      'Use the Menu (☰) to update your profile, view dues/receipts, join online meetings, or vote.',
      'Check "Balance to Contribute" and upload receipts or use committee bank details when paying.',
      'Sub-Committee chat and Musabaqa judging appear in your Menu only when you are assigned.',
    ],
    haSteps: [
      'Yi amfani da Menu (☰) don sabunta bayanai, duba kudin wata/rasidi, shiga taro, ko yin zabe.',
      'Duba sauran kudin da ya rage ka biya kuma ka yi amfani da asusun bankin kwamiti.',
      'Tattaunawar karamin kwamiti za ta bayyana a Menu ne kawai idan an sa ka a ciki.',
    ],
  },
  school: {
    enTitle: 'School Portal Quick Guide',
    haTitle: 'Jagorar Makarantu',
    enSteps: [
      'Use the Menu (☰) to jump to Programs, Student Registration, Payments, Results, or School Profile.',
      'Request to join a program first; once accepted, register participating students.',
      'Upload payment receipts so Super Admin can verify and update your school balance.',
    ],
    haSteps: [
      'Yi amfani da Menu (☰) don shiga Shirye-shirye, Rajistar Dalibai, Biyan Kudi, Sakamako, ko Bayanan Makaranta.',
      'Fara neman shiga shiri; idan an amince, sai ka yi rajistar dalibai.',
      'Saka hoton rasidin biyan kudi domin Super Admin ya tabbatar.',
    ],
  },
};

export function PortalHelpBar({ roleKey }: { roleKey: 'admin' | 'executive' | 'member' | 'school' }) {
  const [open, setOpen] = useState(false);
  const [lang, setLang] = useState<'en' | 'ha'>('en');
  const guide = PORTAL_GUIDES[roleKey] ?? PORTAL_GUIDES.member;

  return (
    <div className="mb-4 flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[var(--brand-green)] hover:text-[var(--brand-green)]"
        >
          <HelpCircle className="h-3.5 w-3.5" />
          <span>{lang === 'ha' ? 'Jagora' : 'Quick Guide'}</span>
        </button>

        <Link
          href="/contact"
          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-[var(--brand-green)] hover:bg-emerald-100"
        >
          <LifeBuoy className="h-3.5 w-3.5" />
          <span>{lang === 'ha' ? 'Tuntubi Tallafi' : 'Contact Support'}</span>
        </Link>
      </div>

      {open && (
        <div className="rounded-2xl border border-emerald-200 bg-white p-4 text-xs space-y-2 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <p className="font-bold text-slate-900">
              {lang === 'ha' ? guide.haTitle : guide.enTitle}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setLang((l) => (l === 'en' ? 'ha' : 'en'))}
                className="rounded-lg border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700"
              >
                {lang === 'en' ? 'Hausa' : 'English'}
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <ul className="space-y-1 text-slate-600 list-disc pl-4">
            {(lang === 'ha' ? guide.haSteps : guide.enSteps).map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
