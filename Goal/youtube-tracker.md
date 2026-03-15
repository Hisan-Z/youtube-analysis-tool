# Goal: YouTube Vibe Coding Topic Tracker

## What This System Does
A full-stack YouTube channel intelligence dashboard tracking 50–100 channels
in the Vibe Coding niche. Monitors uploads, performance, growth signals, and
identifies viral topics across the niche. Fires Discord alerts when a channel
blows up or a topic goes viral.

---

## GOTCHA Framework Map

| Layer | Location |
|---|---|
| Goals (this file) | `goals/youtube-tracker.md` |
| Orchestration | `lib/sync.ts` |
| Tools | `lib/youtube.ts`, `lib/scoring.ts`, `lib/topics.ts`, `lib/discord.ts` |
| Context | `context/niche_keywords.md` |
| Hard Prompts | `hardprompts/topic_extraction.md` |
| Args | `args/tracker.yaml` |

**Golden Rule:** No threshold, no LLM prompt, and no domain knowledge lives
inside TypeScript. They live in their GOTCHA layer files and are loaded at runtime.

---

## A — Architect

### App Brief
- **Problem:** No centralized way to monitor which Vibe Coding / Claude / AI-building
  YouTube channels are uploading, outperforming, or blowing up — and no way to see
  which TOPICS are dominating the niche simultaneously.
- **User:** Me (solo operator, content creator in the Vibe Coding niche)
- **Success:** Open one dashboard and instantly see who uploaded recently, which videos
  are outperforming channel averages, which channels are blowing up, and which topics
  are going viral — with Discord alerts firing automatically.
- **Constraints:**
  - YouTube Data API v3 — 10,000 quota units/day
  - Supabase (Postgres) as database
  - Claude API for topic extraction (model from args)
  - Discord webhook for alerts
  - Sync interval from args (default 6h)
  - Single user — no auth needed
  - ALL thresholds → `args/tracker.yaml`
  - ALL Claude prompts → `hardprompts/topic_extraction.md`
  - ALL niche knowledge → `context/niche_keywords.md`

---

## T — Trace

### Data Schema

```sql
channels (
  id UUID PRIMARY KEY,
  channel_id TEXT UNIQUE NOT NULL,
  channel_name TEXT NOT NULL,
  handle TEXT,
  thumbnail_url TEXT,
  subscriber_count BIGINT,
  avg_views_per_video FLOAT,
  upload_frequency_days FLOAT,
  upload_status TEXT,                 -- 'CONSISTENT'|'SLOWING'|'GOING_QUIET'|'DEAD'
  uploads_playlist_id TEXT,           -- stored once on first add, never re-fetched
  niche_tags TEXT[],
  is_active BOOLEAN DEFAULT true,
  added_at TIMESTAMPTZ DEFAULT NOW(),
  last_synced_at TIMESTAMPTZ
)

videos (
  id UUID PRIMARY KEY,
  channel_id TEXT REFERENCES channels(channel_id),
  video_id TEXT UNIQUE NOT NULL,
  title TEXT,
  published_at TIMESTAMPTZ,
  view_count BIGINT,
  like_count BIGINT,
  comment_count BIGINT,
  duration_seconds INT,
  thumbnail_url TEXT,
  performance_ratio FLOAT,
  performance_tier TEXT,              -- 'VIRAL'|'HOT'|'ABOVE_AVG'|'NORMAL'
  engagement_rate FLOAT,
  engagement_tier TEXT,               -- 'HIGH'|'GOOD'|'LOW'|'DEAD'
  extracted_topics TEXT[],
  topics_extracted_at TIMESTAMPTZ,    -- NULL = needs extraction this sync
  fetched_at TIMESTAMPTZ DEFAULT NOW()
)

channel_snapshots (
  id UUID PRIMARY KEY,
  channel_id TEXT REFERENCES channels(channel_id),
  subscriber_count BIGINT,
  total_view_count BIGINT,
  video_count INT,
  sub_growth_rate FLOAT,
  is_blowing_up BOOLEAN DEFAULT false,
  blow_up_score FLOAT,
  snapshot_at TIMESTAMPTZ DEFAULT NOW()
)

topics (
  id UUID PRIMARY KEY,
  topic_name TEXT UNIQUE NOT NULL,
  first_seen_at TIMESTAMPTZ DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ DEFAULT NOW()
)

video_topics (
  id UUID PRIMARY KEY,
  video_id TEXT REFERENCES videos(video_id),
  topic_id UUID REFERENCES topics(id),
  UNIQUE(video_id, topic_id)
)

topic_snapshots (
  id UUID PRIMARY KEY,
  topic_id UUID REFERENCES topics(id),
  window_start TIMESTAMPTZ,
  window_end TIMESTAMPTZ,
  channel_count INT,
  video_count INT,
  total_views BIGINT,
  avg_performance_ratio FLOAT,
  top_video_id TEXT,
  topic_score FLOAT,
  is_trending BOOLEAN DEFAULT false,
  snapshot_at TIMESTAMPTZ DEFAULT NOW()
)

alerts_log (
  id UUID PRIMARY KEY,
  channel_id TEXT,
  topic_id UUID,
  alert_type TEXT,                    -- 'blowing_up'|'topic_trending'
  triggered_at TIMESTAMPTZ DEFAULT NOW(),
  payload JSONB
)
```

### Integrations Map

| Service | Purpose | Auth | Config |
|---|---|---|---|
| YouTube Data API v3 | Channel stats, videos | API Key | Quota in args |
| Supabase | Postgres DB | Anon/Service Key | RLS off |
| Claude API | Topic extraction | API Key | Model in args |
| Discord Webhook | Alerts | Webhook URL | Dedup in args |
| Vercel Cron | Scheduled sync | CRON_SECRET | Interval in args |

### YouTube API Quota Budget (100 channels)

| Operation | Cost | Runs/Day | Daily Total |
|---|---|---|---|
| channels.list | 1 × 100 | 4x | 400 units |
| playlistItems.list | 1 × 100 | 4x | 400 units |
| videos.list | 1 × 100 | 4x | 400 units |
| **TOTAL** | | | **~1,200/day ✅** |

> ⚠️ NEVER use `search.list` — 100 units per call = instant quota death.
> Always use `playlistItems.list` with stored `uploads_playlist_id`.
> Fetch playlist ID once on channel add. Store it. Never fetch again.

### Technology Stack
- **Frontend:** Next.js 14 (App Router)
- **Backend:** Next.js API Routes
- **Database:** Supabase (Postgres)
- **Scheduler:** Vercel Cron
- **Styling:** Tailwind CSS + shadcn/ui
- **Config:** `js-yaml` loads `args/tracker.yaml` at runtime
- **HTTP:** Native fetch

### Edge Cases
- Channel deleted/private → is_active = false, keep history
- Quota exceeded → log, skip remaining, Discord alert to owner
- Video already in DB → upsert, update counts only
- Channel avg = 0 or too few videos → flag TOO_NEW, skip scoring
- No previous snapshot → skip blow-up detection, wait next cycle
- Claude fails → log, skip extraction, mark videos for retry
- Claude returns bad JSON → catch error, mark for retry
- args file missing → throw: "args/tracker.yaml not found"
- hardprompt missing → throw: "hardprompts/topic_extraction.md not found"
- context missing → log warning, skip synonym normalization

---

## Detection Math & Scoring Logic

All numbers come from `args/tracker.yaml`. Formulas are fixed. Values are not.

### 1. Channel Average Baseline
```
channel_avg_views = SUM(last N video views) / N
  N = args.sync.videos_per_channel

- Exclude videos < args.sync.new_video_exclusion_hours old
- If fewer than args.sync.min_videos_for_scoring → mark TOO_NEW, skip all scoring
- Recalculate every sync
```

### 2. Video Performance Ratio & Tiers
```
performance_ratio = video.view_count / channel.avg_views_per_video

Tiers (thresholds from args.performance):
  VIRAL     → ratio >= viral_threshold       (default 10.0)
  HOT       → ratio >= hot_threshold         (default 3.0)
  ABOVE_AVG → ratio >= above_avg_threshold   (default 1.5)
  NORMAL    → ratio < above_avg_threshold

Recalculate every sync — views grow over time.
```

### 3. Channel Blow Up (BOTH Signals Required)

**Signal A — Subscriber Growth:**
```
sub_growth_rate = ((subs_now - subs_prev) / subs_prev) × 100
Threshold: args.blowup.sub_growth_rate_threshold (default 5%)
Source: current snapshot vs snapshot from args.sync.interval_hours ago
Edge: no previous snapshot → Signal A = FALSE
```

**Signal B — Viral Video Active:**
```
All 3 must be TRUE:
  1. Latest video performance_ratio >= args.performance.viral_threshold
  2. Video published within args.blowup.viral_video_max_age_days
  3. view_count is increasing vs previous sync
```

**Combined:**
```
is_blowing_up = Signal A AND Signal B (BOTH required)

blow_up_score = (sub_growth_rate × args.blowup.blow_up_score_sub_weight)
              + (performance_ratio × args.blowup.blow_up_score_ratio_weight)

Alert fires only when:
  1. is_blowing_up = TRUE
  2. channel_snapshots >= args.blowup.min_snapshots_required
  3. No alert in alerts_log within args.blowup.alert_dedup_hours
  4. is_active = TRUE
```

### 4. Upload Frequency
```
upload_frequency_days = AVG(days between last N uploads)
Tiers from args.upload_frequency:
  CONSISTENT  → days <= consistent_max_days
  SLOWING     → days <= slowing_max_days
  GOING_QUIET → days <= quiet_max_days
  DEAD        → last upload > dead_threshold_days → is_active = false
```

### 5. Engagement Rate
```
engagement_rate = ((likes + comments) / views) × 100
Tiers from args.engagement:
  HIGH  → >= high_threshold
  GOOD  → >= good_threshold
  LOW   → >= low_threshold
  DEAD  → < low_threshold
Edge: views = 0 → NULL
```

### 6. Viral Topic Detection

**Step A — Extraction:**
```
- Run after every sync for all videos where topics_extracted_at IS NULL
- Load prompt from hardprompts/topic_extraction.md
- Inject {max_topics} from args.claude.max_topics_per_video
- Batch ALL unprocessed titles into ONE Claude API call
- Normalize each topic via synonym map from context/niche_keywords.md
- Upsert into topics, insert into video_topics, set topics_extracted_at
```

**Step B — Aggregation (rolling window from args):**
```
For each topic in last args.topics.rolling_window_days:
  channel_count        = COUNT(DISTINCT channel_id)
  video_count          = COUNT(video_id)
  total_views          = SUM(view_count)
  avg_performance_ratio = AVG(performance_ratio)
  top_video_id         = video_id with MAX performance_ratio
```

**Step C — Topic Viral Score:**
```
topic_score = (channel_count        × args.topics.score_channel_weight)
            + (avg_performance_ratio × args.topics.score_ratio_weight)
            + (LOG(total_views + 1)  × args.topics.score_views_weight)

is_trending = TRUE when:
  topic_score >= args.topics.trending_score_threshold
  AND channel_count >= args.topics.min_channels_for_trending

Alert fires when:
  1. is_trending = TRUE
  2. topic_snapshots >= args.topics.min_snapshots_for_alert
  3. No alert in alerts_log within args.topics.alert_dedup_hours
```

### 7. Discord Alert Formats

**Channel Blow Up:**
```
🚀 CHANNEL BLOWING UP

📺 {channel_name}
👥 Subs: {subs_prev} → {subs_now} (+{sub_growth_rate}% in {interval}h)
🔥 Viral Video: "{video_title}" ({performance_ratio}x avg)
📊 Blow Up Score: {blow_up_score}
🔗 https://youtube.com/@{handle}

Triggered by: VibeCoding Tracker
```

**Topic Trending:**
```
🔥 TOPIC GOING VIRAL

📌 Topic: "{topic_name}"
📺 Covered by: {channel_count} channels this week
📈 Avg performance: {avg_performance_ratio}x channel averages
🏆 Top video: "{top_video_title}" by {channel_name} ({ratio}x)
📊 Topic Score: {topic_score}
🎯 Channels: @handle1, @handle2, @handle3...

Triggered by: VibeCoding Tracker
```

### 8. Dashboard Sort Logic
```
Blowing Up Tab:     is_blowing_up = TRUE → blow_up_score DESC
Trending Topics:    is_trending = TRUE → topic_score DESC
Outperforming:      VIRAL → HOT → ABOVE_AVG → ratio DESC within each tier
Recent Uploads:     published_at >= NOW() - recent_uploads_hours → DESC
Channel Manager:    last_synced_at DESC
```

---

## L — Link

### Pre-Build Validation Checklist
```
[ ] args/tracker.yaml exists and parses:
    node -e "const yaml=require('js-yaml'); yaml.load(require('fs').readFileSync('args/tracker.yaml','utf8')); console.log('OK')"

[ ] hardprompts/topic_extraction.md exists:
    cat hardprompts/topic_extraction.md | head -3

[ ] context/niche_keywords.md exists:
    cat context/niche_keywords.md | head -3

[ ] YouTube API Key works:
    GET https://www.googleapis.com/youtube/v3/channels?part=snippet&id=UCsBjURj4Utnb0bmuGZmg76g&key=YOUR_KEY

[ ] Supabase works:
    SQL Editor → SELECT NOW();

[ ] All 7 tables created:
    channels, videos, channel_snapshots, topics, video_topics, topic_snapshots, alerts_log

[ ] Discord webhook works:
    curl -X POST $DISCORD_WEBHOOK_URL -H "Content-Type: application/json" -d '{"content":"test ✅"}'

[ ] Claude API works:
    Test call to model in args.claude.model

[ ] .env.local has all keys:
    YOUTUBE_API_KEY=
    NEXT_PUBLIC_SUPABASE_URL=
    NEXT_PUBLIC_SUPABASE_ANON_KEY=
    SUPABASE_SERVICE_KEY=
    ANTHROPIC_API_KEY=
    DISCORD_WEBHOOK_URL=
    CRON_SECRET=

[ ] playlistItems.list confirmed — search.list never used
```

All green before writing any code.

---

## A — Assemble

### Build Order (do not skip or reorder)

**Step 0 — GOTCHA Files (before any code)**
- Confirm `args/tracker.yaml` exists and loads
- Confirm `hardprompts/topic_extraction.md` exists
- Confirm `context/niche_keywords.md` exists
- Create `lib/config.ts` — loads and exports typed args singleton

**Step 1 — Database**
- Create Supabase project
- Run all 7 table migrations
- Seed 5 channels manually to test schema

**Step 2 — Core Libraries**

`lib/config.ts`
- Loads `args/tracker.yaml` using js-yaml
- Exports typed `loadArgs()` function
- Throws clear error if file missing

`lib/youtube.ts`
- `getChannelStats(channelId)` → subs, views, uploads_playlist_id
- `getLatestVideos(uploadsPlaylistId)` → video ID array
- `getVideoStats(videoIds[])` → views, likes, comments (batch max 50)

`lib/scoring.ts` — all thresholds loaded from args
- `calcAvgViews(videos[], args)`
- `calcPerformanceRatio(video, avgViews, args)` → ratio + tier
- `calcEngagementRate(video, args)` → rate + tier
- `calcUploadFrequency(videos[], args)` → days + status
- `calcSubGrowthRate(snapshotNow, snapshotPrev)`
- `isViralVideoActive(videos[], args)`
- `calcBlowUpScore(subGrowth, ratio, args)`
- `isBlowingUp(signalA, signalB)`

`lib/claude.ts`
- Reads prompt from `hardprompts/topic_extraction.md`
- Injects `{max_topics}` from args at runtime
- `extractTopics(videos[], args)` → { video_id, topics[] }[]
- One API call per sync — never per video

`lib/topics.ts`
- `loadSynonymMap()` → parses `context/niche_keywords.md`
- `normalizeTopic(raw, synonymMap)`
- `upsertTopics(extracted[], synonymMap)`
- `aggregateTopicSnapshots(args)`
- `calcTopicScore(snapshot, args)`
- `flagTrendingTopics(args)`

`lib/sync.ts` — master orchestration, 7 steps in order:
1. `syncAllChannels()` — fetch YouTube data
2. `scoreAllVideos()` — ratios, tiers, engagement
3. `extractAndStoreTopics()` — Claude batch + normalize
4. `aggregateTopics()` — rebuild topic_snapshots
5. `detectChannelBlowUps()` — compare snapshots, set flags
6. `sendChannelAlerts()` — Discord with dedup
7. `sendTopicAlerts()` — Discord with dedup

`lib/supabase.ts` — server (service key) + browser (anon key) clients
`lib/discord.ts` — webhook POST, always logs to alerts_log

**Step 3 — API Routes**

| Route | Method | Purpose |
|---|---|---|
| `/api/channels` | GET | List all channels |
| `/api/channels` | POST | Add channel by URL or ID |
| `/api/channels/[id]` | DELETE | Remove channel |
| `/api/videos` | GET | Videos sorted by ratio DESC |
| `/api/topics` | GET | Trending topics by score DESC |
| `/api/topics/[id]` | GET | All videos for a topic |
| `/api/sync` | POST | Manual sync trigger |
| `/api/cron/sync` | GET | Cron (CRON_SECRET protected) |

**Step 4 — Frontend (5 tabs)**
- **Blowing Up** — channels ranked by blow_up_score
- **Trending Topics** — topics ranked by topic_score, sparkline, channel avatars, top video
- **Outperforming** — VIRAL → HOT → ABOVE AVG videos with tier badges
- **Recent Uploads** — last N hours (from args), topic tags on each video
- **Channel Manager** — add/remove, upload status badge, engagement health column

**Step 5 — Cron**

`vercel.json`:
```json
{ "crons": [{ "path": "/api/cron/sync", "schedule": "0 */6 * * *" }] }
```

Protect route:
```typescript
if (req.headers['x-cron-secret'] !== process.env.CRON_SECRET) {
  return Response.json({ error: 'Unauthorized' }, { status: 403 })
}
```

Note: If `args.sync.interval_hours` is changed, update vercel.json schedule too.

### File Structure
```
/args
  tracker.yaml

/hardprompts
  topic_extraction.md

/context
  niche_keywords.md

/app
  /api
    /channels/route.ts
    /channels/[id]/route.ts
    /videos/route.ts
    /topics/route.ts
    /topics/[id]/route.ts
    /sync/route.ts
    /cron/sync/route.ts
  /dashboard/page.tsx
  /topics/[id]/page.tsx
  /channels/page.tsx
  layout.tsx
  globals.css

/lib
  config.ts
  youtube.ts
  claude.ts
  scoring.ts
  topics.ts
  sync.ts
  supabase.ts
  discord.ts

/components
  ChannelCard.tsx
  VideoCard.tsx
  TopicCard.tsx
  TopicBadge.tsx
  StatsBar.tsx
  BlowingUpBanner.tsx
  ChannelTable.tsx
  TierBadge.tsx

/types
  index.ts

vercel.json
.env.local
```

---

## S — Stress-test

### GOTCHA Layer Tests (run first)
```
[ ] args/tracker.yaml loads without parse errors
[ ] All expected keys present in args (spot check 5 per section)
[ ] hardprompts/topic_extraction.md loads, {max_topics} variable present
[ ] context/niche_keywords.md loads, synonym map parses
[ ] "claude ai" normalizes → "claude"
[ ] "cursor.ai" normalizes → "cursor ai"
[ ] Missing args → clear error thrown, not silent failure
[ ] lib/config.ts types match tracker.yaml structure
```

### Functional Tests
```
[ ] Add channel by URL → DB + Channel Manager
[ ] uploads_playlist_id populated on first add
[ ] Manual sync → videos fetched, ratios + tiers assigned
[ ] VIRAL fires at exact viral_threshold from args
[ ] Change viral_threshold in args → next sync uses new value, no code edit
[ ] Blow-up: sub growth + VIRAL video → is_blowing_up = TRUE
[ ] Blow-up: sub growth only → FALSE
[ ] Blow-up: VIRAL only → FALSE
[ ] Claude batch → topics extracted, normalized, stored
[ ] Topic: 3+ channels + score >= threshold → is_trending = TRUE
[ ] Topic: 2 channels → is_trending = FALSE
[ ] Channel Discord alert received, correct format
[ ] Topic Discord alert received, correct format
[ ] Channel dedup: no second alert within 24h window
[ ] Topic dedup: no second alert within 48h window
[ ] Channel <3 videos → TOO_NEW badge, out of rankings
[ ] Channel dead → is_active = false
[ ] Remove channel → gone from all views
```

### Integration Tests
```
[ ] 100 channels → quota under daily limit
[ ] search.list never called
[ ] Supabase upserts: zero duplicates on re-sync
[ ] Claude: 200 titles in → all topics stored
[ ] Claude failure → sync continues, videos flagged
[ ] topic_snapshots rebuilt not duplicated each sync
[ ] Cron: 403 without CRON_SECRET
[ ] Cron fires on schedule
```

### Edge Case Tests
```
[ ] args.yaml edited → next sync picks up new values
[ ] hardprompt edited → Claude uses new prompt next extraction
[ ] synonym map updated → new normalizations apply next sync
[ ] Channel 0 videos → no crash
[ ] avg_views = 0 → no divide-by-zero
[ ] All videos < 48h → TOO_NEW
[ ] Claude bad JSON → caught, retry flagged
[ ] LOG(0+1) = 0 → no crash
[ ] view_count = 0 → engagement_rate = NULL
```

### User Acceptance
```
[ ] Change VIRAL threshold: edit 1 line in args.yaml, no code change needed
[ ] Add topic synonym: edit 1 line in context/niche_keywords.md
[ ] Update Claude prompt: edit hardprompts/topic_extraction.md, no TS change
[ ] Dashboard shows blow-ups ranked by score
[ ] Dashboard shows trending topics with top video + channel list
[ ] Discord pings fire for channels and topics, no duplicate spam
[ ] System runs every 6h without intervention
[ ] Quota stays under 10,000 units/day
```

---

## Anti-Patterns — Never Do These

1. **Never hardcode thresholds in TypeScript** — everything in `args/tracker.yaml`
2. **Never hardcode Claude prompt in `lib/claude.ts`** — read from `hardprompts/`
3. **Never hardcode synonyms in `lib/topics.ts`** — parse from `context/`
4. **Never use `search.list`** — 100 units/call, kills quota in hours
5. **Never call Claude per video** — always batch all unprocessed titles
6. **Never call YouTube API from frontend** — server-side only
7. **Never skip 48h video exclusion** — creates false VIRAL flags
8. **Never alert without checking alerts_log** — always dedup
9. **Never re-extract topics for old videos** — only topics_extracted_at IS NULL
10. **Never store raw API responses** — parse + normalize first
11. **Never hardcode channel IDs** — database managed
12. **Never blow-up flag on first sync** — need min_snapshots_required
13. **Never trend a topic with < min_channels** — not a niche trend

---

## Deployment Note
Not part of this build. When all tests pass locally, ask explicitly for deploy steps.
Recommended: Vercel free tier — handles Next.js + cron + env vars natively.

---
*ATLAS: Architect → Trace → Link → Assemble → Stress-test*
*GOTCHA: Args | Context | Hard Prompts | Goals | Orchestration | Tools*
