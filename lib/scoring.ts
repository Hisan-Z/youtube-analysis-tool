// All thresholds come from args/tracker.yaml — never hardcoded here
import type { TrackerArgs, PerformanceTier, EngagementTier, UploadStatus } from '@/types'

// Returns -1 when channel has too few eligible videos (TOO_NEW)
export function calcAvgViews(
  videos: Array<{ view_count: number | null; published_at: string | null }>,
  args: TrackerArgs
): number {
  const cutoffMs = args.sync.new_video_exclusion_hours * 60 * 60 * 1000
  const cutoff = new Date(Date.now() - cutoffMs)

  const eligible = videos.filter(
    (v) => v.published_at != null && new Date(v.published_at) < cutoff
  )

  if (eligible.length < args.sync.min_videos_for_scoring) return -1 // TOO_NEW

  const recent = eligible.slice(0, args.sync.videos_per_channel)
  const total = recent.reduce((sum, v) => sum + (v.view_count ?? 0), 0)
  return recent.length > 0 ? total / recent.length : 0
}

export function calcPerformanceRatio(
  viewCount: number,
  avgViews: number,
  args: TrackerArgs
): { ratio: number; tier: PerformanceTier } {
  if (avgViews <= 0) return { ratio: 0, tier: 'NORMAL' }

  const ratio = viewCount / avgViews
  let tier: PerformanceTier = 'NORMAL'

  if (ratio >= args.performance.viral_threshold) tier = 'VIRAL'
  else if (ratio >= args.performance.hot_threshold) tier = 'HOT'
  else if (ratio >= args.performance.above_avg_threshold) tier = 'ABOVE_AVG'

  return { ratio, tier }
}

export function calcEngagementRate(
  likeCount: number,
  commentCount: number,
  viewCount: number,
  args: TrackerArgs
): { rate: number | null; tier: EngagementTier } {
  if (viewCount === 0) return { rate: null, tier: 'DEAD' }

  const rate = ((likeCount + commentCount) / viewCount) * 100
  let tier: EngagementTier = 'DEAD'

  if (rate >= args.engagement.high_threshold) tier = 'HIGH'
  else if (rate >= args.engagement.good_threshold) tier = 'GOOD'
  else if (rate >= args.engagement.low_threshold) tier = 'LOW'

  return { rate, tier }
}

export function calcUploadFrequency(
  publishedDates: string[],
  args: TrackerArgs
): { days: number; status: UploadStatus } {
  if (publishedDates.length < 2) {
    return { days: Infinity, status: 'GOING_QUIET' }
  }

  const timestamps = publishedDates
    .map((d) => new Date(d).getTime())
    .sort((a, b) => b - a) // newest first

  const gaps: number[] = []
  for (let i = 0; i < timestamps.length - 1; i++) {
    gaps.push((timestamps[i] - timestamps[i + 1]) / (1000 * 60 * 60 * 24))
  }

  const avgDays = gaps.reduce((s, g) => s + g, 0) / gaps.length

  // Check if dead: last upload too long ago
  const daysSinceLast = (Date.now() - timestamps[0]) / (1000 * 60 * 60 * 24)
  if (daysSinceLast > args.upload_frequency.dead_threshold_days) {
    return { days: avgDays, status: 'DEAD' }
  }

  let status: UploadStatus = 'GOING_QUIET'
  if (avgDays <= args.upload_frequency.consistent_max_days) status = 'CONSISTENT'
  else if (avgDays <= args.upload_frequency.slowing_max_days) status = 'SLOWING'
  else if (avgDays <= args.upload_frequency.quiet_max_days) status = 'GOING_QUIET'
  else status = 'DEAD'

  return { days: avgDays, status }
}

export function calcSubGrowthRate(subsNow: number, subsPrev: number): number {
  if (subsPrev === 0) return 0
  return ((subsNow - subsPrev) / subsPrev) * 100
}

// Signal B: latest video must be VIRAL + fresh + still growing
export function isViralVideoActive(
  videos: Array<{
    video_id: string
    performance_ratio: number | null
    published_at: string | null
    view_count: number | null
  }>,
  prevViewCounts: Map<string, number>,
  args: TrackerArgs
): boolean {
  if (!videos.length) return false

  const sorted = [...videos].sort(
    (a, b) =>
      new Date(b.published_at ?? 0).getTime() - new Date(a.published_at ?? 0).getTime()
  )

  const latest = sorted[0]
  if (!latest?.published_at) return false

  const maxAgeMs = args.blowup.viral_video_max_age_days * 24 * 60 * 60 * 1000
  const isFresh = new Date(latest.published_at).getTime() > Date.now() - maxAgeMs
  const isViral = (latest.performance_ratio ?? 0) >= args.performance.viral_threshold
  const prevViews = prevViewCounts.get(latest.video_id) ?? 0
  const isGrowing = (latest.view_count ?? 0) > prevViews

  return isViral && isFresh && isGrowing
}

export function calcBlowUpScore(
  subGrowthRate: number,
  performanceRatio: number,
  args: TrackerArgs
): number {
  return (
    subGrowthRate * args.blowup.blow_up_score_sub_weight +
    performanceRatio * args.blowup.blow_up_score_ratio_weight
  )
}

export function isBlowingUp(signalA: boolean, signalB: boolean): boolean {
  return signalA && signalB
}
