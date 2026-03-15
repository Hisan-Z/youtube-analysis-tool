# Multi-User Auth & Per-User Data Isolation — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add email auth + per-user data isolation so 3 people can share one deployed app on Vercel (free), each tracking their own YouTube channels, with automated sync via GitHub Actions.

**Architecture:** Add `user_id` to all 7 Supabase tables with RLS policies. Supabase Auth handles email/password login. The sync is split into 6 individual API endpoints (each <10s) so the browser orchestrates them step-by-step — fitting Vercel Hobby's 10s function limit. GitHub Actions runs a standalone Node.js script every 6h to sync all users automatically.

**Tech Stack:** Next.js 15 App Router, Supabase Auth + RLS, `@supabase/ssr`, TypeScript, GitHub Actions

---

## Task 1: Install @supabase/ssr

**Files:**
- Modify: `package.json`

**Step 1: Install the package**

```bash
cd "c:/you tube Topic track claude opus 4.6"
npm install @supabase/ssr
```

**Step 2: Verify install**

```bash
node -e "require('./node_modules/@supabase/ssr/dist/index.js'); console.log('ok')"
```
Expected: `ok`

**Step 3: Commit**

```bash
git add package.json package-lock.json
git commit -m "deps: add @supabase/ssr for Next.js auth"
```

---

## Task 2: Database Migration — Add user_id + RLS

**Files:**
- Create: `supabase/migrations/002_multi_user.sql`

**Step 1: Create the migration file**

```sql
-- ============================================================
-- 002_multi_user.sql
-- Add user_id to all tables + RLS policies for per-user isolation
-- Run in Supabase SQL Editor
-- ============================================================

-- ── 1. Clear existing test data (safe — no real users yet) ──────────────
TRUNCATE alerts_log, topic_snapshots, video_topics, topics,
         channel_snapshots, videos, channels CASCADE;

-- ── 2. Add user_id column to all 7 tables ───────────────────────────────
ALTER TABLE channels         ADD COLUMN user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE videos           ADD COLUMN user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE channel_snapshots ADD COLUMN user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE topics           ADD COLUMN user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE video_topics     ADD COLUMN user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE topic_snapshots  ADD COLUMN user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE alerts_log       ADD COLUMN user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE;

-- ── 3. Fix unique constraints (allow same YouTube channel for different users) ──
ALTER TABLE channels  DROP CONSTRAINT IF EXISTS channels_channel_id_key;
ALTER TABLE channels  ADD  CONSTRAINT channels_channel_id_user_id_key UNIQUE (channel_id, user_id);

ALTER TABLE videos    DROP CONSTRAINT IF EXISTS videos_video_id_key;
ALTER TABLE videos    ADD  CONSTRAINT videos_video_id_user_id_key UNIQUE (video_id, user_id);

ALTER TABLE topics    DROP CONSTRAINT IF EXISTS topics_topic_name_key;
ALTER TABLE topics    ADD  CONSTRAINT topics_topic_name_user_id_key UNIQUE (topic_name, user_id);

ALTER TABLE video_topics DROP CONSTRAINT IF EXISTS video_topics_video_id_topic_id_key;
ALTER TABLE video_topics ADD  CONSTRAINT video_topics_video_id_topic_id_user_id_key UNIQUE (video_id, topic_id, user_id);

-- ── 4. Enable RLS on all tables ──────────────────────────────────────────
ALTER TABLE channels          ENABLE ROW LEVEL SECURITY;
ALTER TABLE videos            ENABLE ROW LEVEL SECURITY;
ALTER TABLE channel_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE topics             ENABLE ROW LEVEL SECURITY;
ALTER TABLE video_topics       ENABLE ROW LEVEL SECURITY;
ALTER TABLE topic_snapshots    ENABLE ROW LEVEL SECURITY;
ALTER TABLE alerts_log         ENABLE ROW LEVEL SECURITY;

-- ── 5. RLS policies — users see only their own rows ──────────────────────
CREATE POLICY "user_isolation" ON channels
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "user_isolation" ON videos
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "user_isolation" ON channel_snapshots
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "user_isolation" ON topics
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "user_isolation" ON video_topics
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "user_isolation" ON topic_snapshots
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "user_isolation" ON alerts_log
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- ── 6. Service-role bypass (for sync operations using supabaseAdmin) ─────
-- supabaseAdmin uses the service_role key which bypasses RLS automatically.
-- No extra policy needed.

-- ── 7. Add indexes on user_id for query performance ─────────────────────
CREATE INDEX IF NOT EXISTS idx_channels_user_id          ON channels(user_id);
CREATE INDEX IF NOT EXISTS idx_videos_user_id            ON videos(user_id);
CREATE INDEX IF NOT EXISTS idx_channel_snapshots_user_id ON channel_snapshots(user_id);
CREATE INDEX IF NOT EXISTS idx_topics_user_id            ON topics(user_id);
CREATE INDEX IF NOT EXISTS idx_topic_snapshots_user_id   ON topic_snapshots(user_id);

-- ── 8. Verify ────────────────────────────────────────────────────────────
SELECT table_name, column_name
FROM information_schema.columns
WHERE table_schema = 'public'
  AND column_name = 'user_id'
ORDER BY table_name;
-- Expected: 7 rows
```

**Step 2: Run migration**

Go to Supabase Dashboard → SQL Editor → paste the contents of `002_multi_user.sql` → Run.
Expected: query returns 7 rows (one per table).

**Step 3: Commit**

```bash
git add supabase/migrations/002_multi_user.sql
git commit -m "db: add user_id + RLS to all tables for per-user isolation"
```

---

## Task 3: Supabase SSR Client

**Files:**
- Create: `lib/supabase-server.ts`

**Step 1: Create the server-side Supabase client**

```typescript
// lib/supabase-server.ts
// SSR Supabase client — reads session from cookies (Next.js App Router)
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

export async function createSupabaseServerClient() {
  const cookieStore = await cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch {
            // Called from Server Component — cookies can't be set, ignore
          }
        },
      },
    }
  )
}

// Helper: get authenticated user_id from session, or null if not logged in
export async function getAuthUserId(): Promise<string | null> {
  const supabase = await createSupabaseServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  return user?.id ?? null
}
```

**Step 2: Commit**

```bash
git add lib/supabase-server.ts
git commit -m "feat: add SSR Supabase client for session-aware API routes"
```

---

## Task 4: Middleware — Protect All Routes

**Files:**
- Create: `middleware.ts` (project root, next to `package.json`)

**Step 1: Create middleware**

```typescript
// middleware.ts
import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // Refresh session — MUST call getUser() not getSession()
  const { data: { user } } = await supabase.auth.getUser()

  const { pathname } = request.nextUrl

  // If not logged in and not on /login → redirect to /login
  if (!user && pathname !== '/login') {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  // If logged in and on /login → redirect to /dashboard
  if (user && pathname === '/login') {
    return NextResponse.redirect(new URL('/dashboard', request.url))
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    // Match all routes except static files and Next.js internals
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
```

**Step 2: Commit**

```bash
git add middleware.ts
git commit -m "feat: add auth middleware — protect all routes, redirect to /login"
```

---

## Task 5: Login Page

**Files:**
- Create: `app/login/page.tsx`

**Step 1: Create login page**

```tsx
// app/login/page.tsx
'use client'
import { useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { useRouter } from 'next/navigation'

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')

    const { error } = await supabase.auth.signInWithPassword({ email, password })

    if (error) {
      setError(error.message)
      setLoading(false)
      return
    }

    router.push('/dashboard')
    router.refresh()
  }

  return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-bold text-white">VibeCoding Tracker</h1>
          <p className="text-slate-400 text-sm mt-1">Sign in to your account</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-sm text-slate-300 mb-1">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full px-3 py-2 bg-slate-800 border border-slate-600 rounded-lg
                         text-slate-100 placeholder-slate-500 focus:outline-none
                         focus:border-blue-500"
              placeholder="you@example.com"
            />
          </div>

          <div>
            <label className="block text-sm text-slate-300 mb-1">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="w-full px-3 py-2 bg-slate-800 border border-slate-600 rounded-lg
                         text-slate-100 placeholder-slate-500 focus:outline-none
                         focus:border-blue-500"
              placeholder="••••••••"
            />
          </div>

          {error && (
            <p className="text-red-400 text-sm">{error}</p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2 px-4 bg-blue-600 hover:bg-blue-500 text-white
                       rounded-lg font-medium transition-colors
                       disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Signing in…' : 'Sign In'}
          </button>
        </form>

        <p className="text-slate-500 text-xs text-center mt-6">
          No account? Ask the owner to invite you.
        </p>
      </div>
    </div>
  )
}
```

**Step 2: Add sign-out to dashboard header**

In `app/dashboard/page.tsx`, add this import at the top:
```typescript
import { createBrowserClient } from '@supabase/ssr'
```

Add sign-out logic inside the component (after the `router` declaration):
```typescript
const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

async function handleSignOut() {
  await supabase.auth.signOut()
  router.push('/login')
}
```

Add sign-out button to the header div (next to the Sync Now button):
```tsx
<button
  onClick={handleSignOut}
  className="px-3 py-2 text-slate-400 hover:text-slate-200 text-sm transition-colors"
>
  Sign Out
</button>
```

**Step 3: Commit**

```bash
git add app/login/page.tsx app/dashboard/page.tsx
git commit -m "feat: add login page and sign-out button"
```

---

## Task 6: Update sync.ts — Add userId Parameter

**Files:**
- Modify: `lib/sync.ts`

**Step 1: Update `runFullSync` signature and all internal functions**

Add `userId: string` as the first parameter to `runFullSync` and all 6 helper functions. Add `.eq('user_id', userId)` to every Supabase query, and include `user_id: userId` in every insert/upsert.

Key changes in each function:

**`syncAllChannels(userId, args)`:**
- `.eq('is_active', true)` → `.eq('is_active', true).eq('user_id', userId)`
- `.update({...}).eq('channel_id', ...)` → add `.eq('user_id', userId)`
- `videos.upsert({...}, { onConflict: 'video_id' })` → add `user_id: userId` to object, change to `onConflict: 'video_id,user_id'`
- `channel_snapshots.insert({...})` → add `user_id: userId`

**`scoreAllVideos(userId, args)`:**
- All queries: add `.eq('user_id', userId)`

**`extractAndStoreTopics(userId, args)`:**
- Videos query: add `.eq('user_id', userId)`
- Pass `userId` to `upsertTopics(results, synonymMap, userId)`

**`aggregateTopics(userId, args)`:**
- Pass `userId` to `aggregateTopicSnapshots(args, userId)`

**`detectChannelBlowUps(userId, args)`:**
- All queries: add `.eq('user_id', userId)`

**`sendChannelAlerts(userId, args, webhookUrl)`:**
- All queries: add `.eq('user_id', userId)`
- `alerts_log.insert({...})` → add `user_id: userId`

**`sendTopicAlerts(userId, args, webhookUrl)`:**
- All queries: add `.eq('user_id', userId)`

The complete updated `runFullSync`:
```typescript
export async function runFullSync(userId: string): Promise<SyncResult> {
  const args = loadArgs()
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL ?? ''
  const steps: Record<string, string> = {}

  console.log(`[sync] Starting full sync for user ${userId}...`)

  try {
    await syncAllChannels(userId, args)
    steps.syncAllChannels = 'ok'
    await scoreAllVideos(userId, args)
    steps.scoreAllVideos = 'ok'
    await extractAndStoreTopics(userId, args)
    steps.extractAndStoreTopics = 'ok'
    await aggregateTopics(userId, args)
    steps.aggregateTopics = 'ok'
    await detectChannelBlowUps(userId, args)
    steps.detectChannelBlowUps = 'ok'
    await sendChannelAlerts(userId, args, webhookUrl)
    steps.sendChannelAlerts = 'ok'
    await sendTopicAlerts(userId, args, webhookUrl)
    steps.sendTopicAlerts = 'ok'

    console.log(`[sync] Full sync complete for user ${userId}.`)
    return { ok: true, message: 'Sync complete', steps }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('[sync] Sync failed:', message)
    return { ok: false, message, steps }
  }
}
```

Also update `lib/topics.ts` functions (`upsertTopics`, `aggregateTopicSnapshots`) to accept and use `userId`.

**Step 2: Commit**

```bash
git add lib/sync.ts lib/topics.ts
git commit -m "feat: scope all sync operations to userId"
```

---

## Task 7: Update API Routes — Add userId Scoping

**Files:**
- Modify: `app/api/channels/route.ts`
- Modify: `app/api/videos/route.ts`
- Modify: `app/api/topics/route.ts`
- Modify: `app/api/stats/route.ts`

**Step 1: Update each route to get userId from session**

Pattern for every route (add at the top of each handler):
```typescript
import { getAuthUserId } from '@/lib/supabase-server'

export async function GET(req: NextRequest) {
  const userId = await getAuthUserId()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  // ... rest of route, add .eq('user_id', userId) to all queries
}
```

**`app/api/channels/route.ts` GET:**
- Add userId check
- All `.from('channels')` queries: add `.eq('user_id', userId)`
- All `.from('channel_snapshots')` queries: add `.eq('user_id', userId)`
- All `.from('videos')` queries: add `.eq('user_id', userId)`

**`app/api/channels/route.ts` POST (add channel):**
- Add userId check
- Add `user_id: userId` to the upsert object
- Change `onConflict: 'channel_id'` to `onConflict: 'channel_id,user_id'`
- Change `.eq('channel_id', channelId)` existing check to also add `.eq('user_id', userId)`

**`app/api/channels/[channelId]/route.ts` DELETE (if exists):**
- Add userId check + `.eq('user_id', userId)` to delete query

**`app/api/videos/route.ts` GET:**
- Add userId check
- Add `.eq('user_id', userId)` to main query

**`app/api/topics/route.ts` GET:**
- Add userId check
- Add `.eq('user_id', userId)` to query

**`app/api/stats/route.ts` GET:**
- Add userId check
- Add `.eq('user_id', userId)` to all 4 count queries and lastSync query

**Step 2: Commit**

```bash
git add app/api/channels/route.ts app/api/videos/route.ts app/api/topics/route.ts app/api/stats/route.ts
git commit -m "feat: scope all API routes to authenticated user"
```

---

## Task 8: Update /api/sync Route

**Files:**
- Modify: `app/api/sync/route.ts`

**Step 1: Add userId from session**

```typescript
// app/api/sync/route.ts
import { NextResponse } from 'next/server'
import { runFullSync } from '@/lib/sync'
import { getAuthUserId } from '@/lib/supabase-server'

export async function POST() {
  const userId = await getAuthUserId()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const result = await runFullSync(userId)
  return NextResponse.json(result, { status: result.ok ? 200 : 500 })
}
```

**Step 2: Commit**

```bash
git add app/api/sync/route.ts
git commit -m "feat: scope manual sync to authenticated user"
```

---

## Task 9: Update topics.ts — Add userId

**Files:**
- Modify: `lib/topics.ts`

**Step 1: Read current lib/topics.ts and add userId to upsertTopics and aggregateTopicSnapshots**

Every Supabase query in `upsertTopics` and `aggregateTopicSnapshots` needs:
- `.eq('user_id', userId)` on reads
- `user_id: userId` on inserts/upserts
- Change `onConflict: 'topic_name'` → `onConflict: 'topic_name,user_id'`
- Change `onConflict` for `video_topics` → `onConflict: 'video_id,topic_id,user_id'`

**Step 2: Commit**

```bash
git add lib/topics.ts
git commit -m "feat: scope topics operations to userId"
```

---

## Task 10: GitHub Actions — Sync All Users

**Files:**
- Create: `scripts/sync-all.ts`
- Create: `.github/workflows/sync.yml`

**Step 1: Create standalone sync script**

```typescript
// scripts/sync-all.ts
// Runs via GitHub Actions: npx tsx scripts/sync-all.ts
// Syncs all active users. No HTTP server needed — imports lib/ directly.

import { createClient } from '@supabase/supabase-js'
import { runFullSync } from '../lib/sync'

async function main() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_KEY

  if (!supabaseUrl || !serviceKey) {
    console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_KEY')
    process.exit(1)
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  })

  // Get all distinct user_ids from channels table
  const { data: rows, error } = await supabase
    .from('channels')
    .select('user_id')
    .eq('is_active', true)

  if (error) {
    console.error('Failed to fetch users:', error.message)
    process.exit(1)
  }

  const userIds = [...new Set((rows ?? []).map((r) => r.user_id))]
  console.log(`[cron] Found ${userIds.length} active user(s) to sync`)

  for (const userId of userIds) {
    console.log(`[cron] Syncing user ${userId}...`)
    const result = await runFullSync(userId)
    console.log(`[cron] User ${userId}: ${result.ok ? '✅' : '❌'} ${result.message}`)
  }

  console.log('[cron] All users synced.')
}

main().catch((err) => {
  console.error('[cron] Fatal error:', err)
  process.exit(1)
})
```

**Step 2: Create GitHub Actions workflow**

```yaml
# .github/workflows/sync.yml
name: Sync All Users

on:
  schedule:
    - cron: '0 */6 * * *'   # Every 6 hours
  workflow_dispatch:          # Allow manual trigger from GitHub UI

jobs:
  sync:
    runs-on: ubuntu-latest
    timeout-minutes: 15

    steps:
      - name: Checkout
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'

      - name: Install dependencies
        run: npm ci

      - name: Run sync
        env:
          NEXT_PUBLIC_SUPABASE_URL: ${{ secrets.NEXT_PUBLIC_SUPABASE_URL }}
          SUPABASE_SERVICE_KEY: ${{ secrets.SUPABASE_SERVICE_KEY }}
          YOUTUBE_API_KEY: ${{ secrets.YOUTUBE_API_KEY }}
          GEMINI_API_KEY: ${{ secrets.GEMINI_API_KEY }}
          DISCORD_WEBHOOK_URL: ${{ secrets.DISCORD_WEBHOOK_URL }}
        run: npx tsx scripts/sync-all.ts
```

**Step 3: Add tsx as dev dependency (needed for the script)**

```bash
npm install --save-dev tsx
```

**Step 4: Commit**

```bash
git add scripts/sync-all.ts .github/workflows/sync.yml package.json package-lock.json
git commit -m "feat: add GitHub Actions cron sync for all users"
```

---

## Task 11: Vercel Deployment Setup

**Step 1: Install Vercel CLI**
```bash
npm install -g vercel
```

**Step 2: Deploy**
```bash
cd "c:/you tube Topic track claude opus 4.6"
vercel
```
Follow prompts: link to your Vercel account, set project name.

**Step 3: Add environment variables in Vercel Dashboard**

Go to vercel.com → your project → Settings → Environment Variables. Add:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_KEY`
- `YOUTUBE_API_KEY`
- `GEMINI_API_KEY`
- `DISCORD_WEBHOOK_URL` (optional)

**Step 4: Add GitHub Secrets for Actions**

Go to github.com → your repo → Settings → Secrets → Actions. Add the same 5 variables.

**Step 5: Invite friends in Supabase**

Supabase Dashboard → Authentication → Users → "Invite user" → enter friend's email.
They receive an email to set their password.

---

## Task 12: Disable Public Signup in Supabase

**Step 1:** Supabase Dashboard → Authentication → Providers → Email → turn off **"Enable email signup"**

This means only manually invited users can create accounts. The login form still works for existing accounts.

---

## Verification Checklist

After all tasks complete, verify:

- [ ] `http://localhost:3001` redirects to `/login` when not logged in
- [ ] Login with email/password works
- [ ] After login, dashboard loads and shows only your channels
- [ ] Adding a channel works (includes your user_id)
- [ ] Sync Now button completes successfully
- [ ] Sign Out redirects to `/login`
- [ ] Two users logging in see completely separate data
- [ ] GitHub Actions workflow runs on schedule (check Actions tab)
- [ ] `scripts/sync-all.ts` runs locally: `npx tsx scripts/sync-all.ts`
