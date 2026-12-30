'use client';

import { useActionState, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, UserPlus, ShieldAlert } from 'lucide-react';
import { AgreementGate } from '@/components/AgreementGate';
import { BankAccountCard } from '@/components/BankAccountCard';
import { compressFileInputChange } from '@/lib/media/compress';
import { submitMemberApplicationAction, type ApplyState } from './actions';

const initialState: ApplyState = {};
const MEMBER_DRAFT_KEY = 'kycqrdc_member_apply_draft_v1';
const STEPS = ['Personal Details', 'Background', 'Next of Kin', 'Fees & Declaration'];

export function ApplyForm({
  agreementTitle,
  agreementBody,
  agreementVersion,
  agreementToken,
}: {
  agreementTitle: string;
  agreementBody: string;
  agreementVersion: string;
  agreementToken: string;
}) {
  const [state, dispatch, pending] = useActionState(submitMemberApplicationAction, initialState);
  const [dob, setDob] = useState('');
  const [occupation, setOccupation] = useState('');
  const [skills, setSkills] = useState('');
  const [helpArea, setHelpArea] = useState('');
  const [nokRelation, setNokRelation] = useState('');
  const [step, setStep] = useState(0);
  const [draftRestored, setDraftRestored] = useState(false);
  const formRef = useRef<HTMLFormElement | null>(null);

  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    try {
      const saved = localStorage.getItem(MEMBER_DRAFT_KEY);
      if (!saved) return;
      const data = JSON.parse(saved) as Record<string, string>;
      for (const [k, v] of Object.entries(data)) {
        const el = form.elements.namedItem(k) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null;
        if (el && el.type !== 'file' && el.type !== 'checkbox' && el.type !== 'hidden') {
          el.value = v;
        }
      }
      setTimeout(() => {
        if (data.dob) setDob(data.dob);
        if (data.occupation_or_school) setOccupation(data.occupation_or_school);
        if (data.skills) setSkills(data.skills);
        if (data.help_area) setHelpArea(data.help_area);
        if (data.next_of_kin_relationship) setNokRelation(data.next_of_kin_relationship);
        setDraftRestored(true);
      }, 0);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (state.success) {
      try {
        localStorage.removeItem(MEMBER_DRAFT_KEY);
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
      localStorage.setItem(MEMBER_DRAFT_KEY, JSON.stringify(out));
    } catch {
      // ignore
    }
  }

  const isUnder18 = useMemo(() => {
    if (!dob) return false;
    const birth = new Date(dob);
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    const m = today.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
    return age < 18;
  }, [dob]);

  return (
    <div className="min-h-screen bg-[var(--surface-muted)] px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-3xl space-y-5">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[var(--brand-green)]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Home</span>
        </Link>

        <AgreementGate title={agreementTitle} body={agreementBody} version={agreementVersion}>
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8 space-y-6">
            <div className="flex items-center gap-2.5 text-[var(--brand-green)]">
              <UserPlus className="h-6 w-6" />
              <h1 className="text-2xl font-extrabold text-slate-900">New Member Application</h1>
            </div>

            {state.success && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
                {state.success}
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
                  <span>Step {step + 1} of {STEPS.length}: {STEPS[step]}</span>
                  {draftRestored && <span className="text-[var(--brand-green)]">Draft restored</span>}
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full bg-[var(--brand-green)] transition-all"
                    style={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
                  />
                </div>
                <div className="grid grid-cols-4 gap-1.5 pt-1">
                  {STEPS.map((label, idx) => (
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
                      {idx + 1}. {label.split(' ')[0]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Personal details */}
              <section className={step === 0 ? 'space-y-4' : 'hidden'}>
                <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--brand-green)] border-b border-slate-100 pb-2">
                  1. Personal Details
                </h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Full Name *</label>
                    <input name="full_name" required className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Passport Photograph (JPEG/PNG, max 2MB)</label>
                    <input name="photo" type="file" accept="image/jpeg,image/png" onChange={(e) => void compressFileInputChange(e.currentTarget)} className="mt-1 block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-1.5 file:font-semibold file:text-[var(--brand-green)]" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Gender *</label>
                    <select name="gender" required className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm">
                      <option value="">Select gender...</option>
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Date of Birth *</label>
                    <input name="dob" type="date" required value={dob} onChange={(e) => setDob(e.target.value)} className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Phone Number *</label>
                    <input name="phone" required className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700">WhatsApp Number *</label>
                    <input name="whatsapp" required className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-sm font-medium text-slate-700">Email Address *</label>
                    <input name="email" type="email" required className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-sm font-medium text-slate-700">Home Address *</label>
                    <input name="address" required className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Area / Ward *</label>
                    <input name="area" required className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700">LGA *</label>
                    <input name="lga" required className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
                  </div>
                </div>
              </section>

              {/* Background */}
              <section className={step === 1 ? 'space-y-4' : 'hidden'}>
                <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--brand-green)] border-b border-slate-100 pb-2">
                  2. Background
                </h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Occupation or School *</label>
                    <select name="occupation_or_school" required value={occupation} onChange={(e) => setOccupation(e.target.value)} className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm">
                      <option value="">Select...</option>
                      <option value="Student">Student</option>
                      <option value="Teacher / Mallam">Teacher / Mallam</option>
                      <option value="Civil Servant">Civil Servant</option>
                      <option value="Business / Trader">Business / Trader</option>
                      <option value="Artisan">Artisan</option>
                      <option value="Other">Other (Specify)</option>
                    </select>
                    {occupation === 'Other' && (
                      <input name="occupation_or_school_other" required placeholder="Please specify occupation or school" className="mt-2 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
                    )}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Islamic Education *</label>
                    <input name="islamic_education" required placeholder="e.g. Tahfiz, Islamiyya, Madrasah" className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Western Education *</label>
                    <input name="western_education" required placeholder="e.g. SSCE, NCE, Degree" className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Skills *</label>
                    <select name="skills" required value={skills} onChange={(e) => setSkills(e.target.value)} className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm">
                      <option value="">Select...</option>
                      <option value="Qur'an Teaching & Recitation">Qur&apos;an Teaching &amp; Recitation</option>
                      <option value="Media & Graphics">Media &amp; Graphics</option>
                      <option value="ICT & Software">ICT &amp; Software</option>
                      <option value="Event Organization">Event Organization</option>
                      <option value="Finance & Accounting">Finance &amp; Accounting</option>
                      <option value="Other">Other (Specify)</option>
                    </select>
                    {skills === 'Other' && (
                      <input name="skills_other" required placeholder="Please specify your skills" className="mt-2 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
                    )}
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-sm font-medium text-slate-700">Area Where You Want to Help *</label>
                    <select name="help_area" required value={helpArea} onChange={(e) => setHelpArea(e.target.value)} className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm">
                      <option value="">Select...</option>
                      <option value="Musabaqa & Competition Organization">Musabaqa &amp; Competition Organization</option>
                      <option value="Da'wah & Muhadara">Da&apos;wah &amp; Muhadara</option>
                      <option value="Media & Publicity">Media &amp; Publicity</option>
                      <option value="Welfare & Discipline">Welfare &amp; Discipline</option>
                      <option value="Education & Research">Education &amp; Research</option>
                      <option value="Other">Other (Specify)</option>
                    </select>
                    {helpArea === 'Other' && (
                      <input name="help_area_other" required placeholder="Please specify area where you want to help" className="mt-2 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
                    )}
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-sm font-medium text-slate-700">Reason for Joining *</label>
                    <textarea name="reason_for_joining" required rows={3} className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
                  </div>
                </div>
              </section>

              {/* Next of kin */}
              <section className={step === 2 ? 'space-y-4' : 'hidden'}>
                <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--brand-green)] border-b border-slate-100 pb-2">
                  3. Next of Kin
                </h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Next of Kin Name *</label>
                    <input name="next_of_kin_name" required className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Relationship *</label>
                    <select name="next_of_kin_relationship" required value={nokRelation} onChange={(e) => setNokRelation(e.target.value)} className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm">
                      <option value="">Select relationship...</option>
                      <option value="Father">Father</option>
                      <option value="Mother">Mother</option>
                      <option value="Spouse">Spouse</option>
                      <option value="Brother / Sister">Brother / Sister</option>
                      <option value="Guardian">Guardian</option>
                      <option value="Other">Other (Specify)</option>
                    </select>
                    {nokRelation === 'Other' && (
                      <input name="next_of_kin_relationship_other" required placeholder="Please specify relationship" className="mt-2 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
                    )}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Next of Kin Phone *</label>
                    <input name="next_of_kin_phone" required className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Next of Kin Address *</label>
                    <input name="next_of_kin_address" required className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm" />
                  </div>
                </div>

                {isUnder18 && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-3">
                    <div className="flex items-center gap-2 text-amber-800 font-semibold text-sm">
                      <ShieldAlert className="h-4 w-4" />
                      <span>Parent / Guardian Consent Required (Under 18)</span>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <input name="guardian_name" required placeholder="Parent / Guardian Full Name *" className="rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm" />
                      <input name="guardian_phone" required placeholder="Parent / Guardian Phone *" className="rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm" />
                      <input name="guardian_email" type="email" required placeholder="Parent / Guardian Email *" className="rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm" />
                    </div>
                    <label className="flex items-start gap-2 text-xs text-amber-900">
                      <input type="checkbox" name="guardian_consent" required className="mt-0.5" />
                      <span>I confirm that my parent or legal guardian has consented to my membership in KYCQRDC.</span>
                    </label>
                  </div>
                )}
              </section>

              {/* Fees & Receipt */}
              <section className={step === 3 ? 'space-y-4' : 'hidden'}>
                <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--brand-green)] border-b border-slate-100 pb-2">
                  4. Fees &amp; Registration Receipt
                </h2>
                <div className="grid gap-3 sm:grid-cols-3 text-xs">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-slate-500">Joining Fee</p>
                    <p className="text-base font-bold text-slate-900">₦1,500</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-slate-500">ID Card Fee</p>
                    <p className="text-base font-bold text-slate-900">₦1,000</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-slate-500">Monthly Dues</p>
                    <p className="text-base font-bold text-slate-900">₦500 / month</p>
                  </div>
                </div>
                <BankAccountCard compact />
                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Upload Registration Receipt (JPEG/PNG, max 2MB)
                  </label>
                  <input
                    name="receipt_file"
                    type="file"
                    accept="image/jpeg,image/png"
                    onChange={(e) => void compressFileInputChange(e.currentTarget)}
                    className="mt-1 block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-1.5 file:font-semibold file:text-[var(--brand-green)]"
                  />
                </div>
              </section>

              {/* Declaration */}
              <section className={step === 3 ? 'space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4' : 'hidden'}>
                <h2 className="text-sm font-bold text-slate-900">5. Declaration</h2>
                <label className="flex items-start gap-2.5 text-xs text-slate-800">
                  <input type="checkbox" name="declaration_agreed" required className="mt-0.5" />
                  <span>
                    I declare that all information provided is true, and I agree to obey the committee&apos;s bye-law, attend meetings, and pay all applicable dues.
                  </span>
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <input name="declaration_name" required placeholder="Applicant's Full Name *" className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm" />
                  <input name="declaration_date" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm" />
                </div>
              </section>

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

                {step < STEPS.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setStep((s) => Math.min(s + 1, STEPS.length - 1))}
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
                    {pending ? 'Submitting Application...' : 'Submit Membership Application'}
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
