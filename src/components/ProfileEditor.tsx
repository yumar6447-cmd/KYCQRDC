'use client';

import { useActionState, useState } from 'react';
import Image from 'next/image';
import { Save, Sparkles, Eye, EyeOff } from 'lucide-react';
import { updateProfileAction, type ProfileUpdateState } from '@/app/member/profile/actions';

export interface EditableProfileData {
  full_name: string;
  membership_no: string | null;
  role_type: string;
  status: string;
  photo_url: string | null;
  email: string;
  phone: string | null;
  gender: string | null;
  blood_group: string | null;
  dob: string | null;
  address: string | null;
  office_label?: string | null;
}

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const initialState: ProfileUpdateState = {};

function makeStrongPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '@#$%&*!?';
  const all = upper + lower + digits + symbols;
  const pick = (s: string) => s[Math.floor(Math.random() * s.length)];
  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  for (let i = 4; i < 12; i++) chars.push(pick(all));
  return chars.sort(() => Math.random() - 0.5).join('');
}

export function ProfileEditor({ profile }: { profile: EditableProfileData }) {
  const [state, dispatch, pending] = useActionState(updateProfileAction, initialState);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Profile Summary Card */}
      <div className="lg:col-span-4">
        <div className="rounded-3xl border-2 border-[var(--brand-green)] bg-white p-6 shadow-md">
          <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
            <Image src="/logo.png" alt="KYCQRDC" width={44} height={44} className="h-11 w-11" />
            <div>
              <p className="text-xs font-extrabold text-[var(--brand-green)]">KYCQRDC PROFILE</p>
              <p className="text-[11px] text-slate-500">Kadaure New Millennium City, Kaduna</p>
            </div>
          </div>

          <div className="mt-5 flex flex-col items-center text-center">
            {profile.photo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={profile.photo_url}
                alt={profile.full_name}
                className="h-24 w-24 rounded-2xl border border-slate-200 object-cover"
              />
            ) : (
              <div className="flex h-24 w-24 items-center justify-center rounded-2xl bg-emerald-50 text-2xl font-bold text-[var(--brand-green)]">
                {profile.full_name.slice(0, 2).toUpperCase()}
              </div>
            )}

            <h2 className="mt-3 text-lg font-bold text-slate-900">{profile.full_name}</h2>
            <p className="mt-0.5 font-mono text-xs font-bold text-[var(--brand-navy)]">
              {profile.membership_no ?? 'PENDING-ID'}
            </p>
            {profile.office_label && (
              <p className="mt-1 text-xs font-semibold text-[var(--brand-green)]">{profile.office_label}</p>
            )}
            <span className="mt-2 rounded-full bg-emerald-50 px-3 py-0.5 text-xs font-semibold uppercase text-[var(--brand-green)]">
              {profile.status}
            </span>
          </div>

          <div className="mt-5 border-t border-slate-100 pt-3 text-xs text-slate-600 space-y-1.5">
            <p><strong>Email:</strong> {profile.email}</p>
            <p><strong>Phone:</strong> {profile.phone ?? '—'}</p>
            <p><strong>Gender:</strong> <span className="capitalize">{profile.gender ?? '—'}</span></p>
            <p><strong>Blood Group:</strong> {profile.blood_group ?? '—'}</p>
            <p><strong>Date of Birth:</strong> {profile.dob ?? '—'}</p>
            <p><strong>Address:</strong> {profile.address ?? '—'}</p>
          </div>
        </div>
      </div>

      {/* Edit Profile Form */}
      <div className="lg:col-span-8">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="text-lg font-bold text-slate-900">Edit Profile &amp; Login Details</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Update your picture, contact details, blood group, date of birth, or login password.
          </p>

          {state.success && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
              {state.success}
            </div>
          )}
          {state.error && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {state.error}
            </div>
          )}

          <form action={dispatch} className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="full_name" className="block text-xs font-semibold text-slate-700">
                  Full Name *
                </label>
                <input
                  id="full_name"
                  name="full_name"
                  required
                  defaultValue={profile.full_name}
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="photo" className="block text-xs font-semibold text-slate-700">
                  Profile Picture (JPEG/PNG/WebP, max 2MB)
                </label>
                <input
                  id="photo"
                  name="photo"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="mt-1 block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-1.5 file:font-semibold file:text-[var(--brand-green)]"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="email" className="block text-xs font-semibold text-slate-700">
                  Email / Gmail *
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  defaultValue={profile.email}
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="phone" className="block text-xs font-semibold text-slate-700">
                  Phone Number
                </label>
                <input
                  id="phone"
                  name="phone"
                  defaultValue={profile.phone ?? ''}
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="gender" className="block text-xs font-semibold text-slate-700">
                  Gender
                </label>
                <select
                  id="gender"
                  name="gender"
                  defaultValue={profile.gender ?? ''}
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm bg-white"
                >
                  <option value="">Select...</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                </select>
              </div>
              <div>
                <label htmlFor="blood_group" className="block text-xs font-semibold text-slate-700">
                  Blood Group
                </label>
                <select
                  id="blood_group"
                  name="blood_group"
                  defaultValue={profile.blood_group ?? ''}
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm bg-white"
                >
                  <option value="">Select...</option>
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>
                      {bg}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="dob" className="block text-xs font-semibold text-slate-700">
                  Date of Birth
                </label>
                <input
                  id="dob"
                  name="dob"
                  type="date"
                  defaultValue={profile.dob ?? ''}
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="address" className="block text-xs font-semibold text-slate-700">
                Residential Address
              </label>
              <input
                id="address"
                name="address"
                defaultValue={profile.address ?? ''}
                className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="new_password" className="block text-xs font-semibold text-slate-700">
                    New Login Password (optional)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const pw = makeStrongPassword();
                      setNewPassword(pw);
                      setConfirmPassword(pw);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-green)] hover:underline"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Generate</span>
                  </button>
                </div>
                <div className="relative mt-1">
                  <input
                    id="new_password"
                    name="new_password"
                    type={showPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 8 chars (upper, lower, number, symbol)"
                    className="block w-full rounded-xl border border-slate-300 px-3.5 py-2 pr-10 text-sm font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="confirm_password" className="block text-xs font-semibold text-slate-700">
                  Confirm New Password
                </label>
                <div className="relative mt-1">
                  <input
                    id="confirm_password"
                    name="confirm_password"
                    type={showConfirm ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="block w-full rounded-xl border border-slate-300 px-3.5 py-2 pr-10 text-sm font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((prev) => !prev)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700"
                    aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                  >
                    {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={pending}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--brand-green)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--brand-green-dark)] disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              <span>{pending ? 'Saving Profile...' : 'Save Profile'}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
