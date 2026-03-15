// Master sync orchestration — 7 steps in order, never reordered
import { loadArgs } from './config'
import { supabaseAdmin } from './supabase'
import { getChannelStats, getLatestVideos, getVideoStats } from './youtube'
import {
  calcAvgViews,
  calcPerformanceRatio,
  calcEngagementRate,
  calcUploadFrequency,
  calcSubGrowthRate,
  isViralVideoActive,
  calcBlowUpScore,
  isBlowingUp,
} from './scoring'
import { extractTopics } from './claude'
import { loadSynonymMap, upsertTopics, aggregateTopicSnapshots } from './topics'
import { sendChannelBlowUpAlert, sendTopicTrendingAlert, hasRecentAlert } from './discord'

export interface SyncResult {
  ok: boolean
  message: string
  steps?: Record<string, string>
}

export async function runFullSync(userId: string): Promise<SyncResult> {
  const args = loadArgs()
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL ?? ''
  const steps: Record<string, string> = {}

  console.log('[sync] Starting full sync...')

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

    console.log('[sync] Full sync complete.')
    return { ok: true, message: 'Sync complete', steps }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('[sync] Sync failed:', message)
    return { ok: false, message, steps }
  }
}

// ─── Step 1: Fetch YouTube data and upsert channels + videos ────────────────

async function syncAllChannels(userId: string, args: ReturnType<typeof loadArgs>): Promise<void> {
  console.log('[sync] 1/7 Syncing channels...')

  const { data: channels } = await supabaseAdmin
    .from('channels')
    .select('channel_id, uploads_playlist_id')
    .eq('is_active', true)
    .eq('user_id', userId)

  if (!channels?.length) {
    console.log('[sync] No active channels.')
    return
  }

  for (const ch of channels) {
    try {
      const stats = await getChannelStats(ch.channel_id)
      if (!stats) {
        await supabaseAdmin
          .from('channels')
          .update({ is_active: false })
          .eq('channel_id', ch.channel_id)
          .eq('user_id', userId)
        continue
      }

      // Use stored uploads_playlist_id if available — never re-fetch from API
      const uploadsPlaylistId = ch.uploads_playlist_id ?? stats.uploadsPlaylistId

      const videoIds = await getLatestVideos(uploadsPlaylistId, args.sync.videos_per_channel)
      const videoDetails = await getVideoStats(videoIds)

      // Upsert videos
      for (const v of videoDetails) {
        await supabaseAdmin.from('videos').upsert(
          {
            user_id: userId,
            channel_id: ch.channel_id,
            video_id: v.videoId,
            title: v.title,
            published_at: v.publishedAt,
            view_count: v.viewCount,
            like_count: v.likeCount,
            comment_count: v.commentCount,
            duration_seconds: v.durationSeconds,
            thumbnail_url: v.thumbnailUrl,
          },
          { onConflict: 'video_id,user_id' }
        )
      }

      // Store channel snapshot for blow-up detection
      await supabaseAdmin.from('channel_snapshots').insert({
        user_id: userId,
        channel_id: ch.channel_id,
        subscriber_count: stats.subscriberCount,
        total_view_count: stats.totalViewCount,
        video_count: stats.videoCount,
      })

      // Update channel record
      await supabaseAdmin
        .from('channels')
        .update({
          channel_name: stats.channelName,
          handle: stats.handle,
          thumbnail_url: stats.thumbnailUrl,
          subscriber_count: stats.subscriberCount,
          uploads_playlist_id: uploadsPlaylistId,
          last_synced_at: new Date().toISOString(),
        })
        .eq('channel_id', ch.channel_id)
        .eq('user_id', userId)
    } catch (err) {
      console.error(`[sync] Channel ${ch.channel_id} failed:`, err)
    }
  }
}

// ─── Step 2: Score all videos (ratios, tiers, engagement, upload frequency) ─

async function scoreAllVideos(userId: string, args: ReturnType<typeof loadArgs>): Promise<void> {
  console.log('[sync] 2/7 Scoring videos...')

  const { data: channels } = await supabaseAdmin
    .from('channels')
    .select('channel_id')
    .eq('is_active', true)
    .eq('user_id', userId)

  if (!channels?.length) return

  for (const ch of channels) {
    const { data: videos } = await supabaseAdmin
      .from('videos')
      .select('video_id, view_count, like_count, comment_count, published_at')
      .eq('channel_id', ch.channel_id)
      .eq('user_id', userId)
      .order('published_at', { ascending: false })
      .limit(args.sync.videos_per_channel * 2)

    if (!videos?.length) continue

    const avgViews = calcAvgViews(videos, args)

    if (avgViews === -1) {
      // TOO_NEW — not enough eligible videos for scoring
      await supabaseAdmin
        .from('channels')
        .update({ avg_views_per_video: null, upload_status: 'GOING_QUIET' })
        .eq('channel_id', ch.channel_id)
        .eq('user_id', userId)
      continue
    }

    // Upload frequency
    const dates = videos
      .map((v) => v.published_at)
      .filter((d): d is string => d != null)
    const { days, status } = calcUploadFrequency(dates, args)

    await supabaseAdmin
      .from('channels')
      .update({
        avg_views_per_video: avgViews,
        upload_frequency_days: isFinite(days) ? days : null,
        upload_status: status,
        is_active: status !== 'DEAD',
      })
      .eq('channel_id', ch.channel_id)
      .eq('user_id', userId)

    // Score each video
    for (const v of videos) {
      const { ratio, tier } = calcPerformanceRatio(v.view_count ?? 0, avgViews, args)
      const { rate, tier: engTier } = calcEngagementRate(
        v.like_count ?? 0,
        v.comment_count ?? 0,
        v.view_count ?? 0,
        args
      )

      await supabaseAdmin
        .from('videos')
        .update({
          performance_ratio: ratio,
          performance_tier: tier,
          engagement_rate: rate,
          engagement_tier: engTier,
        })
        .eq('video_id', v.video_id)
        .eq('user_id', userId)
    }
  }
}

// ─── Step 3: Extract topics via Claude for unprocessed videos ─────────────

async function extractAndStoreTopics(userId: string, args: ReturnType<typeof loadArgs>): Promise<void> {
  console.log('[sync] 3/7 Extracting topics...')

  const { data: unprocessed } = await supabaseAdmin
    .from('videos')
    .select('video_id, title')
    .is('topics_extracted_at', null)
    .not('title', 'is', null)
    .eq('user_id', userId)

  if (!unprocessed?.length) {
    console.log('[sync] No videos need topic extraction.')
    return
  }

  console.log(`[sync] Extracting topics for ${unprocessed.length} videos...`)

  const synonymMap = loadSynonymMap()

  try {
    const results = await extractTopics(
      unprocessed.map((v) => ({ video_id: v.video_id, title: v.title! })),
      args
    )
    await upsertTopics(results, synonymMap, userId)
  } catch (err) {
    // Log but don't fail the sync — videos stay with topics_extracted_at=NULL for retry
    console.error('[sync] Topic extraction failed (will retry next sync):', err)
  }
}

// ─── Step 4: Aggregate topic_snapshots ────────────────────────────────────

async function aggregateTopics(userId: string, _args: ReturnType<typeof loadArgs>): Promise<void> {
  console.log('[sync] 4/7 Aggregating topic snapshots...')
  await aggregateTopicSnapshots(_args, userId)
}

// ─── Step 5: Detect channel blow-ups ─────────────────────────────────────

async function detectChannelBlowUps(
  userId: string,
  args: ReturnType<typeof loadArgs>
): Promise<void> {
  console.log('[sync] 5/7 Detecting channel blow-ups...')

  const { data: channels } = await supabaseAdmin
    .from('channels')
    .select('channel_id, channel_name, handle, subscriber_count')
    .eq('is_active', true)
    .eq('user_id', userId)

  if (!channels?.length) return

  const intervalMs = args.sync.interval_hours * 60 * 60 * 1000
  const prevSnapshotCutoff = new Date(Date.now() - intervalMs).toISOString()

  for (const ch of channels) {
    try {
      // Need min_snapshots_required snapshots before blow-up can fire
      const { count } = await supabaseAdmin
        .from('channel_snapshots')
        .select('id', { count: 'exact', head: true })
        .eq('channel_id', ch.channel_id)
        .eq('user_id', userId)

      if ((count ?? 0) < args.blowup.min_snapshots_required) continue

      // Get snapshot from ~interval_hours ago (Signal A baseline)
      const { data: prevSnaps } = await supabaseAdmin
        .from('channel_snapshots')
        .select('id, subscriber_count')
        .eq('channel_id', ch.channel_id)
        .eq('user_id', userId)
        .lte('snapshot_at', prevSnapshotCutoff)
        .order('snapshot_at', { ascending: false })
        .limit(1)

      const prevSnap = prevSnaps?.[0]
      if (!prevSnap) continue

      // Get latest snapshot
      const { data: currSnaps } = await supabaseAdmin
        .from('channel_snapshots')
        .select('id, subscriber_count')
        .eq('channel_id', ch.channel_id)
        .eq('user_id', userId)
        .order('snapshot_at', { ascending: false })
        .limit(1)

      const currSnap = currSnaps?.[0]
      if (!currSnap) continue

      // Signal A: subscriber growth
      const subGrowth = calcSubGrowthRate(
        currSnap.subscriber_count ?? 0,
        prevSnap.subscriber_count ?? 0
      )
      const signalA = subGrowth >= args.blowup.sub_growth_rate_threshold

      // Signal B: viral video active
      const { data: videos } = await supabaseAdmin
        .from('videos')
        .select('video_id, performance_ratio, published_at, view_count')
        .eq('channel_id', ch.channel_id)
        .eq('user_id', userId)
        .order('published_at', { ascending: false })
        .limit(5)

      // prevViewCounts: approximate as 0 for new videos (conservative)
      const prevViewCounts = new Map<string, number>()
      const signalB = isViralVideoActive(videos ?? [], prevViewCounts, args)

      const blowing = isBlowingUp(signalA, signalB)

      const latestViral = (videos ?? []).find(
        (v) => (v.performance_ratio ?? 0) >= args.performance.viral_threshold
      )

      const blowUpScore = blowing
        ? calcBlowUpScore(subGrowth, latestViral?.performance_ratio ?? 0, args)
        : 0

      // Update the latest snapshot by ID
      await supabaseAdmin
        .from('channel_snapshots')
        .update({
          is_blowing_up: blowing,
          blow_up_score: blowUpScore,
          sub_growth_rate: subGrowth,
        })
        .eq('id', currSnap.id)
        .eq('user_id', userId)
    } catch (err) {
      console.error(`[sync] Blow-up detection failed for ${ch.channel_id}:`, err)
    }
  }
}

// ─── Step 6: Send channel blow-up Discord alerts ─────────────────────────

async function sendChannelAlerts(
  userId: string,
  args: ReturnType<typeof loadArgs>,
  webhookUrl: string
): Promise<void> {
  console.log('[sync] 6/7 Sending channel alerts...')
  if (!webhookUrl) return

  const { data: blowingUp } = await supabaseAdmin
    .from('channel_snapshots')
    .select('channel_id, subscriber_count, blow_up_score, sub_growth_rate')
    .eq('is_blowing_up', true)
    .eq('user_id', userId)
    .order('snapshot_at', { ascending: false })

  if (!blowingUp?.length) return

  const seen = new Set<string>()

  for (const snap of blowingUp) {
    if (seen.has(snap.channel_id)) continue
    seen.add(snap.channel_id)

    try {
      const noRecentAlert = !(await hasRecentAlert(
        snap.channel_id,
        null,
        'blowing_up',
        args.blowup.alert_dedup_hours,
        userId
      ))
      if (!noRecentAlert) continue

      const { data: ch } = await supabaseAdmin
        .from('channels')
        .select('channel_name, handle, subscriber_count')
        .eq('channel_id', snap.channel_id)
        .eq('user_id', userId)
        .single()

      if (!ch) continue

      // Find the viral video
      const { data: viralVideos } = await supabaseAdmin
        .from('videos')
        .select('title, performance_ratio')
        .eq('channel_id', snap.channel_id)
        .eq('user_id', userId)
        .eq('performance_tier', 'VIRAL')
        .order('performance_ratio', { ascending: false })
        .limit(1)

      const viralVideo = viralVideos?.[0]
      if (!viralVideo) continue

      await sendChannelBlowUpAlert(
        snap.channel_id,
        {
          channelName: ch.channel_name,
          handle: ch.handle,
          subsPrev:
            (ch.subscriber_count ?? 0) -
            Math.round(
              ((snap.sub_growth_rate ?? 0) / 100) * (ch.subscriber_count ?? 0)
            ),
          subsNow: ch.subscriber_count ?? 0,
          subGrowthRate: snap.sub_growth_rate ?? 0,
          intervalHours: args.sync.interval_hours,
          videoTitle: viralVideo.title ?? 'Unknown video',
          performanceRatio: viralVideo.performance_ratio ?? 0,
          blowUpScore: snap.blow_up_score ?? 0,
        },
        webhookUrl,
        userId
      )
    } catch (err) {
      console.error(`[sync] Channel alert failed for ${snap.channel_id}:`, err)
    }
  }
}

// ─── Step 7: Send topic trending Discord alerts ──────────────────────────

async function sendTopicAlerts(
  userId: string,
  args: ReturnType<typeof loadArgs>,
  webhookUrl: string
): Promise<void> {
  console.log('[sync] 7/7 Sending topic alerts...')
  if (!webhookUrl) return

  const { data: trending } = await supabaseAdmin
    .from('topic_snapshots')
    .select('topic_id, channel_count, avg_performance_ratio, top_video_id, topic_score')
    .eq('is_trending', true)
    .eq('user_id', userId)
    .order('topic_score', { ascending: false })
    .limit(args.dashboard.max_trending_topics_shown)

  if (!trending?.length) return

  const seen = new Set<string>()

  for (const snap of trending) {
    if (seen.has(snap.topic_id)) continue
    seen.add(snap.topic_id)

    try {
      // Need min_snapshots_for_alert snapshots before first alert
      const { count } = await supabaseAdmin
        .from('topic_snapshots')
        .select('id', { count: 'exact', head: true })
        .eq('topic_id', snap.topic_id)
        .eq('user_id', userId)

      if ((count ?? 0) < args.topics.min_snapshots_for_alert) continue

      const noRecentAlert = !(await hasRecentAlert(
        null,
        snap.topic_id,
        'topic_trending',
        args.topics.alert_dedup_hours,
        userId
      ))
      if (!noRecentAlert) continue

      const { data: topic } = await supabaseAdmin
        .from('topics')
        .select('topic_name')
        .eq('id', snap.topic_id)
        .eq('user_id', userId)
        .single()

      if (!topic) continue

      let topVideoTitle = 'Unknown'
      let topChannelName = 'Unknown'
      let topRatio = 0

      if (snap.top_video_id) {
        const { data: topVideo } = await supabaseAdmin
          .from('videos')
          .select('title, performance_ratio, channel_id')
          .eq('video_id', snap.top_video_id)
          .eq('user_id', userId)
          .single()

        if (topVideo) {
          topVideoTitle = topVideo.title ?? 'Unknown'
          topRatio = topVideo.performance_ratio ?? 0

          const { data: topCh } = await supabaseAdmin
            .from('channels')
            .select('channel_name')
            .eq('channel_id', topVideo.channel_id)
            .eq('user_id', userId)
            .single()

          topChannelName = topCh?.channel_name ?? 'Unknown'
        }
      }

      // Get handles of channels covering this topic
      const { data: vtRows } = await supabaseAdmin
        .from('video_topics')
        .select('video_id')
        .eq('topic_id', snap.topic_id)
        .eq('user_id', userId)
        .limit(20)

      const handles: string[] = []
      if (vtRows?.length) {
        const videoIds = vtRows.map((r) => r.video_id)
        const { data: vids } = await supabaseAdmin
          .from('videos')
          .select('channel_id')
          .in('video_id', videoIds)
          .eq('user_id', userId)

        if (vids?.length) {
          const channelIds = Array.from(new Set(vids.map((v) => v.channel_id)))
          const { data: chans } = await supabaseAdmin
            .from('channels')
            .select('handle')
            .in('channel_id', channelIds)
            .eq('user_id', userId)
            .not('handle', 'is', null)
            .limit(10)

          for (const c of chans ?? []) {
            if (c.handle) handles.push(c.handle)
          }
        }
      }

      await sendTopicTrendingAlert(
        snap.topic_id,
        {
          topicName: topic.topic_name,
          channelCount: snap.channel_count ?? 0,
          avgPerformanceRatio: snap.avg_performance_ratio ?? 0,
          topVideoTitle,
          topChannelName,
          topRatio,
          topicScore: snap.topic_score ?? 0,
          handles,
        },
        webhookUrl,
        userId
      )
    } catch (err) {
      console.error(`[sync] Topic alert failed for ${snap.topic_id}:`, err)
    }
  }
}
