'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, School } from 'lucide-react';
import { AgreementGate } from '@/components/AgreementGate';
import { BankAccountCard } from '@/components/BankAccountCard';
import { compressFileInputChange } from '@/lib/media/compress';
import { submitSchoolRegistrationAction, type SchoolRegState } from './actions';

const SCHOOL_DRAFT_KEY = 'kycqrdc_school_reg_draft_v1';
const SCHOOL_STEPS = ['School Details', 'Head & Contact', 'Payment & Agreement'];

export interface ProgramOption {
  id: string;
  title_en: string;
  program_type: string;
  base_fee: number;
}

const initialState: SchoolRegState = {};

export function SchoolRegisterForm({
  programs,
  programFeeDefault,
  studentFeeDefault,
  agreementTitle,
  agreementBody,
  agreementVersion,
  agreementToken,
}: {
  programs: ProgramOption[];
  programFeeDefault: number;
  studentFeeDefault: number;
  agreementTitle: string;
  agreementBody: string;
  agreementVersion: string;
  agreementToken: string;
}) {
  const [state, dispatch, pending] = useActionState(submitSchoolRegistrationAction, initialState);
  const [selectedProgramId, setSelectedProgramId] = useState('');
  const [studentCount, setStudentCount] = useState(0);
  const [amountPaid, setAmountPaid] = useState(0);
  const [schoolType, setSchoolType] = useState('');
  const [step, setStep] = useState(0);
  const [draftRestored, setDraftRestored] = useState(false);
  const formRef = useRef<HTMLFormElement | null>(null);

  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    try {
      const saved = localStorage.getItem(SCHOOL_DRAFT_KEY);
      if (!saved) return;
      const data = JSON.parse(saved) as Record<string, string>;
      for (const [k, v] of Object.entries(data)) {
        const el = form.elements.namedItem(k) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null;
        if (el && el.type !== 'file' && el.type !== 'checkbox' && el.type !== 'hidden') {
          el.value = v;
        }
      }
      setTimeout(() => {
        if (data.school_type) setSchoolType(data.school_type);
        if (data.program_id) setSelectedProgramId(data.program_id);
        if (data.student_count_estimate) setStudentCount(Number(data.student_count_estimate) || 0);
        if (data.payment_amount) setAmountPaid(Number(data.payment_amount) || 0);
        setDraftRestored(true);
      }, 0);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (state.success) {
      try {
        localStorage.removeItem(SCHOOL_DRAFT_KEY);
      } catch {
        // ignore
      }
    }
  }, [state.success]);

  function saveDraft() {
    const form = formRef.current;
    if (!form) return;
    try {
      const out: Record<string, string> = {};
      const fd = new FormData(form);
      for (const [k, v] of fd.entries()) {
        if (typeof v === 'string' && k !== 'agreement_token') out[k] = v;
      }
      localStorage.setItem(SCHOOL_DRAFT_KEY, JSON.stringify(out));
    } catch {
      // ignore
    }
  }

  const total = (selectedProgramId ? programFeeDefault : 0) + Math.max(studentCount, 0) * studentFeeDefault;
  const balance = Math.max(total - Math.max(amountPaid, 0), 0);

  return (
    <div className="min-h-screen bg-[var(--surface-muted)] px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[var(--brand-green)]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Home</span>
          </Link>
          <Link
            href="/login"
            className="rounded-xl border border-emerald-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-[var(--brand-green)] hover:bg-emerald-50"
          >
            School Login →
          </Link>
        </div>

        <AgreementGate title={agreementTitle} body={agreementBody} version={agreementVersion}>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8 space-y-6">
          <div>
            <div className="flex items-center gap-2.5 text-[var(--brand-green)]">
              <School className="h-6 w-6" />
              <h1 className="text-2xl font-extrabold text-slate-900">School Registration Portal</h1>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Complete all sections below. Once Super Admin verifies your details and payment, your School ID (e.g.{' '}
              <code>KYCQRDC/SCH/001</code>) and a secure password setup link will be sent to your email.
            </p>
          </div>

          {state.success && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 space-y-3">
              <p className="font-semibold">{state.success}</p>
              {state.details && (
                <div className="rounded-lg border border-emerald-200 bg-white p-3 text-xs space-y-1 text-slate-700">
                  <p className="font-bold text-slate-900">Submitted Registration Summary (Status: Pending):</p>
                  <p><strong>Reference Number:</strong> <span className="font-mono font-bold text-[var(--brand-green)]">{state.details.registrationRef}</span></p>
                  <p><strong>School:</strong> {state.details.name} {state.details.nameAr ? `(${state.details.nameAr})` : ''}</p>
                  <p><strong>Type:</strong> {state.details.schoolType} · <strong>Year:</strong> {state.details.establishedYear || '—'}</p>
                  <p><strong>Location:</strong> {state.details.address}, {state.details.area}, {state.details.lga}</p>
                  <p><strong>Teachers / Students:</strong> {state.details.teachersCount} teachers · {state.details.studentCount} students</p>
                  <p><strong>Head of School:</strong> {state.details.headName} · <strong>Contact:</strong> {state.details.contactPerson}</p>
                  <p>
                    <strong>Total:</strong> ₦{state.details.totalFee.toLocaleString()} ·{' '}
                    <strong>Paid:</strong> ₦{state.details.amountPaid.toLocaleString()} ·{' '}
                    <strong>Balance:</strong> ₦{state.details.balance.toLocaleString()}
                  </p>
                </div>
              )}
            </div>
          )}

          {state.error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
              {state.error}
            </div>
          )}

          <form ref={formRef} onChange={saveDraft} action={dispatch} className="space-y-6">
            <input type="hidden" name="agreement_token" value={agreementToken} />

            {/* Step Progress Bar */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-600">
                <span>Step {step + 1} of {SCHOOL_STEPS.length}: {SCHOOL_STEPS[step]}</span>
                {draftRestored && <span className="text-[var(--brand-green)]">Draft restored</span>}
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-[var(--brand-green)] transition-all"
                  style={{ width: `${((step + 1) / SCHOOL_STEPS.length) * 100}%` }}
                />
              </div>
              <div className="grid grid-cols-3 gap-1.5 pt-1">
                {SCHOOL_STEPS.map((label, idx) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setStep(idx)}
                    className={`rounded-lg py-1.5 text-[11px] font-semibold ${
                      idx === step
                        ? 'bg-emerald-50 text-[var(--brand-green)] border border-emerald-200'
                        : 'bg-slate-50 text-slate-500'
                    }`}
                  >
                    {idx + 1}. {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Section 1: School Details */}
            <fieldset className={step === 0 ? 'space-y-4 rounded-xl border border-slate-200 p-4' : 'hidden'}>
              <legend className="px-2 text-sm font-bold text-[var(--brand-green)]">1. School Details</legend>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="name" className="block text-xs font-semibold text-slate-700">School Name *</label>
                  <input id="name" name="name" required className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label htmlFor="name_ar" className="block text-xs font-semibold text-slate-700">Arabic Name (Optional)</label>
                  <input id="name_ar" name="name_ar" dir="rtl" className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="school_type" className="block text-xs font-semibold text-slate-700">School Type *</label>
                  <select id="school_type" name="school_type" required value={schoolType} onChange={(e) => setSchoolType(e.target.value)} className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white">
                    <option value="">Select...</option>
                    <option value="Islamiyya">Islamiyya</option>
                    <option value="Tahfiz">Tahfiz</option>
                    <option value="Other">Other (Specify)</option>
                  </select>
                  {schoolType === 'Other' && (
                    <input name="school_type_other" required placeholder="Please specify school type" className="mt-2 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  )}
                </div>
                <div>
                  <label htmlFor="established_year" className="block text-xs font-semibold text-slate-700">Year Established</label>
                  <input id="established_year" name="established_year" type="number" min={1900} max={2030} placeholder="e.g. 2015" className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label htmlFor="logo" className="block text-xs font-semibold text-slate-700">School Logo (Image)</label>
                  <input id="logo" name="logo" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => void compressFileInputChange(e.currentTarget)} className="mt-1 block w-full text-xs" />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="sm:col-span-1">
                  <label htmlFor="address" className="block text-xs font-semibold text-slate-700">Address *</label>
                  <input id="address" name="address" required className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label htmlFor="area" className="block text-xs font-semibold text-slate-700">Area *</label>
                  <input id="area" name="area" required className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label htmlFor="lga" className="block text-xs font-semibold text-slate-700">LGA *</label>
                  <input id="lga" name="lga" required className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-4">
                <div>
                  <label htmlFor="phone" className="block text-xs font-semibold text-slate-700">School Phone *</label>
                  <input id="phone" name="phone" required className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label htmlFor="email" className="block text-xs font-semibold text-slate-700">School Email *</label>
                  <input id="email" name="email" type="email" required className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label htmlFor="teachers_count" className="block text-xs font-semibold text-slate-700">No. of Teachers *</label>
                  <input id="teachers_count" name="teachers_count" type="number" min={0} required className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label htmlFor="student_count_estimate" className="block text-xs font-semibold text-slate-700">No. of Students *</label>
                  <input
                    id="student_count_estimate"
                    name="student_count_estimate"
                    type="number"
                    min={0}
                    required
                    value={studentCount}
                    onChange={(e) => setStudentCount(Number(e.target.value) || 0)}
                    className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </fieldset>

            {/* Section 2: Head of School & Contact Person */}
            <fieldset className={step === 1 ? 'space-y-4 rounded-xl border border-slate-200 p-4' : 'hidden'}>
              <legend className="px-2 text-sm font-bold text-[var(--brand-green)]">2. Head of School &amp; Contact Person</legend>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="head_name" className="block text-xs font-semibold text-slate-700">Head of School Name *</label>
                  <input id="head_name" name="head_name" required className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label htmlFor="head_phone" className="block text-xs font-semibold text-slate-700">Head Phone *</label>
                  <input id="head_phone" name="head_phone" required className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label htmlFor="head_email" className="block text-xs font-semibold text-slate-700">Head Email *</label>
                  <input id="head_email" name="head_email" type="email" required className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="contact_person" className="block text-xs font-semibold text-slate-700">Contact Person Name *</label>
                  <input id="contact_person" name="contact_person" required className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label htmlFor="contact_position" className="block text-xs font-semibold text-slate-700">Position *</label>
                  <input id="contact_position" name="contact_position" required className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label htmlFor="contact_phone" className="block text-xs font-semibold text-slate-700">Contact Phone *</label>
                  <input id="contact_phone" name="contact_phone" required className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="contact_whatsapp" className="block text-xs font-semibold text-slate-700">WhatsApp Number</label>
                  <input id="contact_whatsapp" name="contact_whatsapp" className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label htmlFor="contact_email" className="block text-xs font-semibold text-slate-700">Contact Email *</label>
                  <input id="contact_email" name="contact_email" type="email" required className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
              </div>
            </fieldset>

            {/* Section 3: Registration, Payment & Rules Agreement */}
            <fieldset className={step === 2 ? 'space-y-4 rounded-xl border border-slate-200 p-4' : 'hidden'}>
              <legend className="px-2 text-sm font-bold text-[var(--brand-green)]">3. Registration &amp; Payment</legend>

              <BankAccountCard compact />

              <div className="rounded-xl bg-slate-50 p-3 text-xs space-y-1">
                <p><strong>Program Fee:</strong> ₦{programFeeDefault.toLocaleString()} per school for each program</p>
                <p><strong>Student Fee:</strong> ₦{studentFeeDefault.toLocaleString()} for each registered student</p>
                <p className="pt-1 text-sm font-bold text-slate-900">
                  Total: ₦{total.toLocaleString()} · Paid: ₦{amountPaid.toLocaleString()} · Balance: ₦{balance.toLocaleString()}
                </p>
              </div>

              <div>
                <label htmlFor="program_id" className="block text-xs font-semibold text-slate-700">
                  Program to Join (Optional — ₦{programFeeDefault.toLocaleString()})
                </label>
                <select
                  id="program_id"
                  name="program_id"
                  value={selectedProgramId}
                  onChange={(e) => setSelectedProgramId(e.target.value)}
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="">None yet (join later after approval)</option>
                  {programs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title_en} ({p.program_type.replace('_', ' ')})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-4 sm:grid-cols-4">
                <div>
                  <label htmlFor="payment_method" className="block text-xs font-semibold text-slate-700">Payment Method</label>
                  <select id="payment_method" name="payment_method" className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white">
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="cash">Cash</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="payment_date" className="block text-xs font-semibold text-slate-700">Payment Date</label>
                  <input id="payment_date" name="payment_date" type="date" className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label htmlFor="payment_amount" className="block text-xs font-semibold text-slate-700">Amount Paid (₦)</label>
                  <input
                    id="payment_amount"
                    name="payment_amount"
                    type="number"
                    min={0}
                    value={amountPaid}
                    onChange={(e) => setAmountPaid(Number(e.target.value) || 0)}
                    className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="receipt_file" className="block text-xs font-semibold text-slate-700">Receipt Upload (JPEG/PNG, max 2MB)</label>
                  <input id="receipt_file" name="receipt_file" type="file" accept="image/jpeg,image/png" onChange={(e) => void compressFileInputChange(e.currentTarget)} className="mt-1 block w-full text-xs" />
                </div>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 space-y-2.5">
                <label className="flex items-start gap-2 text-xs font-semibold text-slate-800">
                  <input type="checkbox" name="rules_agreed" required className="mt-0.5" />
                  <span>
                    We agree to follow the KYCQRDC committee&apos;s rules and Bye-Law.
                  </span>
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="representative_name" className="block text-xs font-semibold text-slate-700">Representative Name *</label>
                    <input id="representative_name" name="representative_name" required className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm" />
                  </div>
                  <div>
                    <label htmlFor="agreement_date" className="block text-xs font-semibold text-slate-700">Agreement Date *</label>
                    <input id="agreement_date" name="agreement_date" type="date" required className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm" />
                  </div>
                </div>
              </div>
            </fieldset>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              {step > 0 ? (
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.max(s - 1, 0))}
                  className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700"
                >
                  ← Back
                </button>
              ) : (
                <span />
              )}

              {step < SCHOOL_STEPS.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.min(s + 1, SCHOOL_STEPS.length - 1))}
                  className="rounded-xl bg-[var(--brand-green)] px-6 py-3 text-sm font-semibold text-white"
                >
                  Next Step →
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={pending}
                  className="w-full sm:w-auto rounded-xl bg-[var(--brand-green)] px-6 py-3 text-sm font-semibold text-white hover:bg-[var(--brand-green-dark)] disabled:opacity-60"
                >
                  {pending ? 'Submitting School Registration...' : 'Submit School Registration'}
                </button>
              )}
            </div>
          </form>
        </div>
        </AgreementGate>
      </div>
    </div>
  );
}
