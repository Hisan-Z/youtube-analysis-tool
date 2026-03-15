# Multi-User Auth & Per-User Data Isolation
**Date:** 2026-03-15
**Status:** Approved

## Goal
Support 3 users (owner + 2 friends) on one deployed app. Each user tracks their own YouTube channels and sees only their own data. Accounts are invite-only — no public signup.

---

## Architecture: Option A — `user_id` column on all tables

Add `user_id UUID REFERENCES auth.users(id)` to all 7 tables. Supabase Row Level Security (RLS) enforces isolation at the database level — every query is automatically scoped to the authenticated user. No API route can accidentally leak another user's data.

---

## Database Changes

**New migration** (`002_multi_user.sql`):

1. Add `user_id` column to all 7 tables: `channels`, `videos`, `channel_snapshots`, `topics`, `video_topics`, `topic_snapshots`, `alerts_log`
2. Change unique constraints:
   - `channels.channel_id` UNIQUE → `UNIQUE(channel_id, user_id)` (two users can track same YouTube channel)
   - `videos.video_id` UNIQUE → `UNIQUE(video_id, user_id)`
3. Enable RLS on all tables
4. Add per-table policy: `user_id = auth.uid()`
5. Add service-role bypass policy for sync operations

---

## Authentication

- **Login page** at `/login` — email + password via Supabase Auth (`signInWithPassword`)
- **No signup page** — accounts created manually in Supabase Dashboard → Authentication → Users → "Invite user"
- **Middleware** (`middleware.ts`) — protects all routes under `/dashboard`, `/api/*`. Unauthenticated → redirect to `/login`
- **Sign-out button** in dashboard header
- **Supabase SSR** — use `@supabase/ssr` package for session handling in Next.js App Router

---

## Sync Changes

The sync currently runs as one global operation. With per-user isolation:

1. Each sync step receives `user_id` from the authenticated session
2. All DB reads/writes in sync steps are scoped to that `user_id`
3. The sync is split into 6 individual API endpoints (one per step) to stay under Vercel's 10s serverless timeout:
   - `POST /api/sync/channels` — fetch YouTube data, upsert channels + videos
   - `POST /api/sync/score` — score videos
   - `POST /api/sync/topics` — extract topics via Gemini
   - `POST /api/sync/aggregate` — aggregate topic snapshots
   - `POST /api/sync/blowup` — detect channel blow-ups
   - `POST /api/sync/alerts` — send Discord alerts
4. The existing `POST /api/sync` (full sync button) chains all 6 steps in sequence — still used by the dashboard "Sync Now" button
5. For GitHub Actions cron: calls each step endpoint individually, passing `CRON_SECRET` header

---

## GitHub Actions Cron

File: `.github/workflows/sync.yml`

- Runs every 6 hours (`0 */6 * * *`)
- Fetches all active `user_id`s from Supabase using service key
- For each user, calls all 6 step endpoints in sequence
- Protected by `CRON_SECRET` env var stored in GitHub Secrets

---

## Hosting

- **Vercel Hobby (free)** — hosts the Next.js app
- **Supabase free tier** — already in use
- **GitHub Actions free tier** — runs the cron sync

---

## User Onboarding Flow

1. Owner deploys app to Vercel
2. Owner goes to Supabase Dashboard → Authentication → Users → "Invite user"
3. Friend receives email, clicks link, sets password
4. Friend logs into the deployed app at the Vercel URL
5. Friend adds their YouTube channels and runs their first sync

---

## Files Changed

| File | Change |
|---|---|
| `supabase/migrations/002_multi_user.sql` | New migration — user_id columns + RLS |
| `middleware.ts` | New — session check, route protection |
| `app/login/page.tsx` | New — email/password login form |
| `lib/supabase-server.ts` | New — SSR Supabase client for server components/routes |
| `lib/sync.ts` | Update — all functions accept `userId` param |
| `app/api/sync/route.ts` | Update — read userId from session, chain 6 steps |
| `app/api/sync/channels/route.ts` | New — step 1 endpoint |
| `app/api/sync/score/route.ts` | New — step 2 endpoint |
| `app/api/sync/topics/route.ts` | New — step 3 endpoint |
| `app/api/sync/aggregate/route.ts` | New — step 4 endpoint |
| `app/api/sync/blowup/route.ts` | New — step 5 endpoint |
| `app/api/sync/alerts/route.ts` | New — step 6 endpoint |
| `app/api/channels/route.ts` | Update — scope queries to userId |
| `app/api/videos/route.ts` | Update — scope queries to userId |
| `app/api/topics/route.ts` | Update — scope queries to userId |
| `app/api/stats/route.ts` | Update — scope queries to userId |
| `app/dashboard/page.tsx` | Update — add sign-out button |
| `.github/workflows/sync.yml` | New — cron workflow |
