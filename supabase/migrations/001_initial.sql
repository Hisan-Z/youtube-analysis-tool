-- ============================================================
-- YouTube Vibe Coding Tracker — Initial Schema
-- Run this in Supabase SQL Editor to create all 7 tables
-- ============================================================

-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- TABLE 1: channels
-- ============================================================
CREATE TABLE IF NOT EXISTS channels (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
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
);

-- ============================================================
-- TABLE 2: videos
-- ============================================================
CREATE TABLE IF NOT EXISTS videos (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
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
);

-- ============================================================
-- TABLE 3: channel_snapshots
-- ============================================================
CREATE TABLE IF NOT EXISTS channel_snapshots (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  channel_id TEXT REFERENCES channels(channel_id),
  subscriber_count BIGINT,
  total_view_count BIGINT,
  video_count INT,
  sub_growth_rate FLOAT,
  is_blowing_up BOOLEAN DEFAULT false,
  blow_up_score FLOAT,
  snapshot_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- TABLE 4: topics
-- ============================================================
CREATE TABLE IF NOT EXISTS topics (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  topic_name TEXT UNIQUE NOT NULL,
  first_seen_at TIMESTAMPTZ DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- TABLE 5: video_topics
-- ============================================================
CREATE TABLE IF NOT EXISTS video_topics (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  video_id TEXT REFERENCES videos(video_id),
  topic_id UUID REFERENCES topics(id),
  UNIQUE(video_id, topic_id)
);

-- ============================================================
-- TABLE 6: topic_snapshots
-- ============================================================
CREATE TABLE IF NOT EXISTS topic_snapshots (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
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
);

-- ============================================================
-- TABLE 7: alerts_log
-- ============================================================
CREATE TABLE IF NOT EXISTS alerts_log (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  channel_id TEXT,
  topic_id UUID,
  alert_type TEXT,                    -- 'blowing_up'|'topic_trending'
  triggered_at TIMESTAMPTZ DEFAULT NOW(),
  payload JSONB
);

-- ============================================================
-- INDEXES (performance for dashboard queries)
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_videos_channel_id ON videos(channel_id);
CREATE INDEX IF NOT EXISTS idx_videos_published_at ON videos(published_at DESC);
CREATE INDEX IF NOT EXISTS idx_videos_performance_tier ON videos(performance_tier);
CREATE INDEX IF NOT EXISTS idx_videos_topics_null ON videos(topics_extracted_at) WHERE topics_extracted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_channel_snapshots_channel_id ON channel_snapshots(channel_id);
CREATE INDEX IF NOT EXISTS idx_channel_snapshots_snapshot_at ON channel_snapshots(snapshot_at DESC);
CREATE INDEX IF NOT EXISTS idx_video_topics_video_id ON video_topics(video_id);
CREATE INDEX IF NOT EXISTS idx_video_topics_topic_id ON video_topics(topic_id);
CREATE INDEX IF NOT EXISTS idx_topic_snapshots_topic_id ON topic_snapshots(topic_id);
CREATE INDEX IF NOT EXISTS idx_topic_snapshots_snapshot_at ON topic_snapshots(snapshot_at DESC);
CREATE INDEX IF NOT EXISTS idx_topic_snapshots_trending ON topic_snapshots(is_trending) WHERE is_trending = TRUE;
CREATE INDEX IF NOT EXISTS idx_alerts_log_triggered_at ON alerts_log(triggered_at DESC);
CREATE INDEX IF NOT EXISTS idx_channels_is_active ON channels(is_active) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_channel_snapshots_blowing_up ON channel_snapshots(is_blowing_up) WHERE is_blowing_up = TRUE;

-- ============================================================
-- VERIFY: should return 7 rows
-- ============================================================
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name IN (
    'channels','videos','channel_snapshots',
    'topics','video_topics','topic_snapshots','alerts_log'
  )
ORDER BY table_name;
