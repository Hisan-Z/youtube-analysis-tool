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

-- Drop FK constraints that depend on channels(channel_id) unique index first
ALTER TABLE videos            DROP CONSTRAINT IF EXISTS videos_channel_id_fkey;
ALTER TABLE channel_snapshots DROP CONSTRAINT IF EXISTS channel_snapshots_channel_id_fkey;

-- Now safe to drop and recreate channels unique constraint
ALTER TABLE channels  DROP CONSTRAINT IF EXISTS channels_channel_id_key;
ALTER TABLE channels  ADD  CONSTRAINT channels_channel_id_user_id_key UNIQUE (channel_id, user_id);

-- Recreate the FK constraints as composite (channel_id, user_id) since unique key is now composite
ALTER TABLE videos            ADD CONSTRAINT videos_channel_id_fkey
  FOREIGN KEY (channel_id, user_id) REFERENCES channels(channel_id, user_id) ON DELETE CASCADE;
ALTER TABLE channel_snapshots ADD CONSTRAINT channel_snapshots_channel_id_fkey
  FOREIGN KEY (channel_id, user_id) REFERENCES channels(channel_id, user_id) ON DELETE CASCADE;

-- Drop FKs that depend on videos(video_id) and topics(topic_name) before altering their unique keys
ALTER TABLE video_topics DROP CONSTRAINT IF EXISTS video_topics_video_id_fkey;
ALTER TABLE video_topics DROP CONSTRAINT IF EXISTS video_topics_topic_id_fkey;

ALTER TABLE videos    DROP CONSTRAINT IF EXISTS videos_video_id_key;
ALTER TABLE videos    ADD  CONSTRAINT videos_video_id_user_id_key UNIQUE (video_id, user_id);

ALTER TABLE topics    DROP CONSTRAINT IF EXISTS topics_topic_name_key;
ALTER TABLE topics    ADD  CONSTRAINT topics_topic_name_user_id_key UNIQUE (topic_name, user_id);

ALTER TABLE video_topics DROP CONSTRAINT IF EXISTS video_topics_video_id_topic_id_key;
ALTER TABLE video_topics ADD  CONSTRAINT video_topics_video_id_topic_id_user_id_key UNIQUE (video_id, topic_id, user_id);

-- Recreate video_topics FKs as composite
ALTER TABLE video_topics ADD CONSTRAINT video_topics_video_id_fkey
  FOREIGN KEY (video_id, user_id) REFERENCES videos(video_id, user_id) ON DELETE CASCADE;
ALTER TABLE video_topics ADD CONSTRAINT video_topics_topic_id_fkey
  FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE CASCADE;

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

-- ── 6. Add indexes on user_id for query performance ─────────────────────
CREATE INDEX IF NOT EXISTS idx_channels_user_id          ON channels(user_id);
CREATE INDEX IF NOT EXISTS idx_videos_user_id            ON videos(user_id);
CREATE INDEX IF NOT EXISTS idx_channel_snapshots_user_id ON channel_snapshots(user_id);
CREATE INDEX IF NOT EXISTS idx_topics_user_id            ON topics(user_id);
CREATE INDEX IF NOT EXISTS idx_topic_snapshots_user_id   ON topic_snapshots(user_id);

-- ── 7. Verify ────────────────────────────────────────────────────────────
SELECT table_name, column_name
FROM information_schema.columns
WHERE table_schema = 'public'
  AND column_name = 'user_id'
ORDER BY table_name;
-- Expected: 7 rows
