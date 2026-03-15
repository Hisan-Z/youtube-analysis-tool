// ============================================================
// Database row types
// ============================================================

export type PerformanceTier = 'VIRAL' | 'HOT' | 'ABOVE_AVG' | 'NORMAL'
export type EngagementTier = 'HIGH' | 'GOOD' | 'LOW' | 'DEAD'
export type UploadStatus = 'CONSISTENT' | 'SLOWING' | 'GOING_QUIET' | 'DEAD'
export type AlertType = 'blowing_up' | 'topic_trending'

export interface Channel {
  id: string
  channel_id: string
  channel_name: string
  handle: string | null
  thumbnail_url: string | null
  subscriber_count: number | null
  avg_views_per_video: number | null
  upload_frequency_days: number | null
  upload_status: UploadStatus | null
  uploads_playlist_id: string | null
  niche_tags: string[] | null
  is_active: boolean
  added_at: string
  last_synced_at: string | null
}

export interface Video {
  id: string
  channel_id: string
  video_id: string
  title: string | null
  published_at: string | null
  view_count: number | null
  like_count: number | null
  comment_count: number | null
  duration_seconds: number | null
  thumbnail_url: string | null
  performance_ratio: number | null
  performance_tier: PerformanceTier | null
  engagement_rate: number | null
  engagement_tier: EngagementTier | null
  extracted_topics: string[] | null
  topics_extracted_at: string | null
  fetched_at: string
}

export interface ChannelSnapshot {
  id: string
  channel_id: string
  subscriber_count: number | null
  total_view_count: number | null
  video_count: number | null
  sub_growth_rate: number | null
  is_blowing_up: boolean
  blow_up_score: number | null
  snapshot_at: string
}

export interface Topic {
  id: string
  topic_name: string
  first_seen_at: string
  last_seen_at: string
}

export interface VideoTopic {
  id: string
  video_id: string
  topic_id: string
}

export interface TopicSnapshot {
  id: string
  topic_id: string
  window_start: string | null
  window_end: string | null
  channel_count: number | null
  video_count: number | null
  total_views: number | null
  avg_performance_ratio: number | null
  top_video_id: string | null
  topic_score: number | null
  is_trending: boolean
  snapshot_at: string
}

export interface AlertLog {
  id: string
  channel_id: string | null
  topic_id: string | null
  alert_type: AlertType
  triggered_at: string
  payload: Record<string, unknown>
}

// ============================================================
// GOTCHA Args type — mirrors args/tracker.yaml exactly
// ============================================================

export interface TrackerArgs {
  sync: {
    interval_hours: number
    videos_per_channel: number
    new_video_exclusion_hours: number
    min_videos_for_scoring: number
  }
  performance: {
    viral_threshold: number
    hot_threshold: number
    above_avg_threshold: number
  }
  blowup: {
    sub_growth_rate_threshold: number
    growing_rate_threshold: number
    viral_video_max_age_days: number
    min_snapshots_required: number
    blow_up_score_sub_weight: number
    blow_up_score_ratio_weight: number
    alert_dedup_hours: number
  }
  upload_frequency: {
    consistent_max_days: number
    slowing_max_days: number
    quiet_max_days: number
    dead_threshold_days: number
  }
  engagement: {
    high_threshold: number
    good_threshold: number
    low_threshold: number
  }
  topics: {
    rolling_window_days: number
    min_channels_for_trending: number
    trending_score_threshold: number
    score_channel_weight: number
    score_ratio_weight: number
    score_views_weight: number
    max_topics_per_video: number
    alert_dedup_hours: number
    min_snapshots_for_alert: number
  }
  claude: {
    model: string
    max_titles_per_batch: number
    max_tokens: number
    hardprompt_file: string
  }
  youtube: {
    quota_daily_limit: number
    quota_warning_threshold: number
    batch_size: number
  }
  dashboard: {
    recent_uploads_hours: number
    max_blowup_channels_shown: number
    max_trending_topics_shown: number
    max_outperforming_videos_shown: number
  }
}
