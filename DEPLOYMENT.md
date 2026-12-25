# KYCQRDC Committee App — Deployment & Backups Guide

## 1. Supabase Setup
1. Create a new Supabase project.
2. Open the **SQL Editor** and run the migrations in exact order:
   - `supabase/migrations/001_phase1_core_schema.sql`
   - `supabase/migrations/002_phase1_seed.sql`
   - `supabase/migrations/003_phase2_public_cms.sql`
   - `supabase/migrations/004_phase3_members.sql`
   - `supabase/migrations/005_phase4_executives_tasks.sql`
   - `supabase/migrations/006_phase5_schools_programs.sql`
   - `supabase/migrations/007_phase6_accounts.sql`
   - `supabase/migrations/008_phase7_meetings_voting_discipline.sql`
3. Create Storage buckets in Supabase Storage:
   - `member-photos` (Public read for approved ID cards/avatars, authenticated upload)
   - `receipts` (Private; accessible to Finance, Auditor, and Super Admin)
   - `media` (Public read for published albums)
4. Enable **Automated Daily Backups** in Supabase Dashboard → Settings → Database → Backups (and use **Admin → Settings → Download Full JSON Backup** for on-demand exports).
5. Create the initial Super Admin user in Supabase Auth, insert their `profiles` row with `role_type = 'super_admin'` and `status = 'active'`, and sign in at `/login` to enroll TOTP 2FA on `/admin/security`.

## 2. Environment Variables
Copy `.env.example` to `.env.local` (or configure in Vercel Project Settings):
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `NEXT_PUBLIC_APP_URL`
- `RESEND_API_KEY` (and optional `RESEND_FROM_EMAIL`)
- `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `NEXT_PUBLIC_LIVEKIT_URL`
- `PAYSTACK_SECRET_KEY` (optional; enable/disable anytime in Admin → Settings)

## 3. Deploy to Vercel
1. Push the repository to GitHub/GitLab.
2. Import into Vercel, add the environment variables above, and deploy.
3. Verify the live site on both phone (375px) and desktop (1280px+) widths, and test installing the PWA from Chrome/Safari ("Add to Home Screen").
