# EngageCore

AI-powered Employee Social Engagement Management Platform. **Engage. Compete. Get Recognised.**

Built incrementally against the EngageCore PRD v1.0. Phases 1–7 are built: organisations, team invites, social identities, campaigns, evidence uploads, AI verification with human review, points and leaderboards, rewards, analytics, CSV exports and the platform (super admin) dashboard.

## Stack (all free tiers)

Next.js 15 (App Router) · TypeScript · Tailwind CSS v4 · shadcn/ui · Supabase (Postgres, Auth, Storage) · Vercel · Groq Vision (screenshot verification).
Data access uses the Supabase client only (no ORM), always under Row Level Security.

## Getting started

1. Create a free project at [supabase.com](https://supabase.com).
2. Apply the database migrations in order: open **SQL Editor** in the Supabase dashboard, paste
   `supabase/migrations/20261202000100_foundation.sql` and run it, then do the same with
   `supabase/migrations/20261202000200_platform.sql` (it also creates the private `evidence` storage bucket), then
   `supabase/migrations/20261202000300_invite_links.sql`, then `supabase/migrations/20261202000400_campaign_media_invites.sql`, `supabase/migrations/20261202000500_link_clicks.sql`, `supabase/migrations/20261202000600_public_campaigns.sql` and `supabase/migrations/20261202000700_engagement_features.sql`.
   (Or, with the Supabase CLI: `npx supabase link --project-ref <ref>` then `npx supabase db push`.)
3. In **Authentication → URL Configuration**, set the Site URL (e.g. `http://localhost:3000`) and add
   `http://localhost:3000/auth/callback` (plus your Vercel URL's `/auth/callback`) to the redirect URLs.
4. Copy `.env.example` to `.env.local` and fill in the Project URL and publishable key (Connect menu, or **Project Settings → API Keys**).
   For AI verification also set `SUPABASE_SERVICE_ROLE_KEY` (secret key, same page) and `GROQ_API_KEY`
   (free at console.groq.com). Both are server-only: on Vercel add them as **Secret** variables. Without them,
   uploads still work and every submission goes to the human review queue.
5. `npm install` then `npm run dev`, and open http://localhost:3000.

### Making someone a super admin

Platform admin access is never granted through the app. Run in the SQL editor:

```sql
insert into public.platform_admins (user_id)
select id from auth.users where email = 'you@example.com';
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Local development server |
| `npm run build` | Production build (also type-checks) |
| `npm run lint` | ESLint |
| `npm run test:db` | Runs the RLS / tenant-isolation checks and the end-to-end platform flow against `$DATABASE_URL` |

`npm run test:db` needs a Postgres connection string. Against a plain local Postgres, load
`supabase/tests/local_auth_stub.sql` and the migrations first; against Supabase, use the database connection string
(it runs in a transaction and rolls back).

## How it fits together

```
src/
  app/
    (marketing)/        Public website
    (auth)/             Login, organisation registration, password reset + server actions
    auth/callback/      Email-link (PKCE) landing route
    dashboard/          Sends each user to the right area for their role
    admin/              Organisation dashboard (owner, admin, marketing manager, reviewer)
    employee/           Employee app
    super-admin/        EngageCore platform admin
    access/             Signed in but no usable workspace (no invite, deactivated, suspended)
  components/ui/        shadcn/ui components (brand-themed)
  lib/
    supabase/           Browser, server and middleware clients
    auth/context.ts     Session context + requireArea() server guard
    permissions/        Roles, capabilities, protected routes
    validation/         zod schemas for every server action
  types/database.ts     Database types (regenerate with `supabase gen types`)
supabase/
  migrations/           Schema, RLS policies, sign-up trigger
  tests/                Tenant-isolation checks
docs/brand-guidelines.md
```

### How people join and take part

1. An owner or admin opens **Team** and creates invite links (`/join/<token>`); no email service is needed.
   - **Public link:** one link for many people, always joins as Employee, with optional use limit and expiry.
   - **Private link:** one person, single use. Admin, marketing manager and reviewer invites must be locked to an email.
   - **CSV import** creates private links in bulk. Existing members can be promoted from the Members list.
2. The employee signs up through the link, adds their social usernames under **Social accounts**, and an admin verifies them.
3. A marketing manager creates a **campaign**, adds the posts to engage with and a **challenge** per activity (like, comment, share…)
   with points, adds rewards, and publishes it.
4. Employees upload a screenshot per challenge. Groq checks platform, username and activity; results go to **Submissions**.
   AI-matched results are approved automatically only if the organisation turns that on in **Settings**.
5. Points are written to an append-only ledger only when a submission is approved. Leaderboards, rewards and analytics read from it.

### Security model

- Every organisation-owned table has `organisation_id` and RLS. Helper functions live in a non-exposed `private` schema.
- Organisation registration is atomic: the sign-up trigger creates the profile, the organisation and the owner membership.
- Clients can only update whitelisted columns (e.g. organisation settings, own name). Status, roles and memberships
  are server-controlled; Phase 2 adds validated server functions for invitations and role changes.
- Points, submission statuses and AI results are never written by the browser. Approvals, adjustments and
  AI results go through SECURITY DEFINER functions; AI results can only be recorded with the service-role key.
- Evidence screenshots live in a private bucket under `{organisation}/{user}/`, readable only by the uploader and reviewers.
- Super admins see per-organisation counts (`platform_overview()`) but cannot read rosters, audit logs or employee evidence.
- Route protection: middleware refreshes the session and blocks signed-out users; each area layout re-checks the role
  on the server with `requireArea()`.

## Phases

1. **Brand and foundation** ✅
2. **Organisation and employee management** ✅
3. **Campaign management** ✅
4. **Employee participation** ✅
5. **EngageCore AI (Groq Vision)** ✅
6. **Scoring and leaderboard** ✅
7. **Rewards and analytics** ✅
8. Testing and deployment (in progress)
