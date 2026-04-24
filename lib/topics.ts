// Topic normalization, upsert, aggregation, and trending detection
// Synonym map loaded from context/niche_keywords.md — never hardcoded
import * as fs from 'fs'
import * as path from 'path'
import { supabaseAdmin } from './supabase'
import type { VideoTopicResult } from './claude'
import type { TrackerArgs } from '@/types'

type SynonymMap = Map<string, string>

export function loadSynonymMap(): SynonymMap {
  const filePath = path.join(/*turbopackIgnore: true*/ process.cwd(), 'context', 'niche_keywords.md')

  if (!fs.existsSync(filePath)) {
    console.warn('[topics] context/niche_keywords.md not found — skipping synonym normalization')
    return new Map()
  }

  const content = fs.readFileSync(filePath, 'utf8')
  const map: SynonymMap = new Map()

  // Find "## Topic Synonym Map" section, stop at next "##"
  const sectionMatch = content.match(/## Topic Synonym Map([\s\S]*?)(?=\n##|$)/)
  if (!sectionMatch) return map

  for (const line of sectionMatch[1].split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue
    // Accept both "→" (unicode arrow) and "->" (ASCII)
    const arrowMatch = line.match(/^(.+?)\s*(?:→|->)\s*(.+)$/)
    if (arrowMatch) {
      const variant = arrowMatch[1].trim().toLowerCase()
      const canonical = arrowMatch[2].trim().toLowerCase()
      map.set(variant, canonical)
    }
  }

  return map
}

export function normalizeTopic(raw: string, synonymMap: SynonymMap): string {
  const lower = raw.trim().toLowerCase()
  return synonymMap.get(lower) ?? lower
}

export async function upsertTopics(
  extracted: VideoTopicResult[],
  synonymMap: SynonymMap,
  userId: string
): Promise<void> {
  for (const { video_id, topics } of extracted) {
    const normalized = topics
      .map((t) => normalizeTopic(t, synonymMap))
      .filter((t) => t.length > 0)

    if (!normalized.length) {
      // Still mark as extracted even if no topics found
      await supabaseAdmin
        .from('videos')
        .update({ extracted_topics: [], topics_extracted_at: new Date().toISOString() })
        .eq('video_id', video_id)
        .eq('user_id', userId)
      continue
    }

    for (const topicName of normalized) {
      // Upsert topic — update last_seen_at on conflict
      const { data: topic, error: topicError } = await supabaseAdmin
        .from('topics')
        .upsert(
          { topic_name: topicName, last_seen_at: new Date().toISOString(), user_id: userId },
          { onConflict: 'topic_name,user_id' }
        )
        .select('id')
        .single()

      if (topicError || !topic) {
        console.error(`[topics] Failed to upsert topic "${topicName}":`, topicError?.message)
        continue
      }

      // Insert video_topic link, ignore if already exists
      await supabaseAdmin
        .from('video_topics')
        .upsert(
          { video_id, topic_id: topic.id, user_id: userId },
          { onConflict: 'video_id,topic_id,user_id' }
        )
    }

    // Mark video as extracted
    await supabaseAdmin
      .from('videos')
      .update({
        extracted_topics: normalized,
        topics_extracted_at: new Date().toISOString(),
      })
      .eq('video_id', video_id)
      .eq('user_id', userId)
  }
}

export async function aggregateTopicSnapshots(args: TrackerArgs, userId: string): Promise<void> {
  const windowStart = new Date(
    Date.now() - args.topics.rolling_window_days * 24 * 60 * 60 * 1000
  )
  const windowEnd = new Date()

  const { data: allTopics } = await supabaseAdmin
    .from('topics')
    .select('id, topic_name')
    .eq('user_id', userId)

  if (!allTopics?.length) return

  for (const topic of allTopics) {
    // Get all video_topic links for this topic, join to videos
    const { data: vtRows } = await supabaseAdmin
      .from('video_topics')
      .select('video_id')
      .eq('topic_id', topic.id)
      .eq('user_id', userId)

    if (!vtRows?.length) continue

    const videoIds = vtRows.map((r) => r.video_id)

    // Get video data within the rolling window
    const { data: videos } = await supabaseAdmin
      .from('videos')
      .select('video_id, channel_id, view_count, performance_ratio, published_at')
      .in('video_id', videoIds)
      .eq('user_id', userId)
      .gte('published_at', windowStart.toISOString())

    if (!videos?.length) continue

    const channelIds = Array.from(new Set(videos.map((v) => v.channel_id)))
    const totalViews = videos.reduce((s, v) => s + (v.view_count ?? 0), 0)
    const avgRatio =
      videos.reduce((s, v) => s + (v.performance_ratio ?? 0), 0) / videos.length
    const topVideo = videos.reduce(
      (best, v) =>
        (v.performance_ratio ?? 0) > (best?.performance_ratio ?? -1) ? v : best,
      null as (typeof videos)[0] | null
    )

    const topicScore = calcTopicScore(channelIds.length, avgRatio, totalViews, args)
    const isTrending =
      topicScore >= args.topics.trending_score_threshold &&
      channelIds.length >= args.topics.min_channels_for_trending

    await supabaseAdmin.from('topic_snapshots').insert({
      topic_id: topic.id,
      user_id: userId,
      window_start: windowStart.toISOString(),
      window_end: windowEnd.toISOString(),
      channel_count: channelIds.length,
      video_count: videos.length,
      total_views: totalViews,
      avg_performance_ratio: avgRatio,
      top_video_id: topVideo?.video_id ?? null,
      topic_score: topicScore,
      is_trending: isTrending,
    })
  }
}

export function calcTopicScore(
  channelCount: number,
  avgPerformanceRatio: number,
  totalViews: number,
  args: TrackerArgs
): number {
  return (
    channelCount * args.topics.score_channel_weight +
    avgPerformanceRatio * args.topics.score_ratio_weight +
    Math.log(totalViews + 1) * args.topics.score_views_weight
  )
}

export async function flagTrendingTopics(): Promise<void> {
  // Update last_seen_at for topics that are currently trending
  const { data: trending } = await supabaseAdmin
    .from('topic_snapshots')
    .select('topic_id')
    .eq('is_trending', true)
    .gte(
      'snapshot_at',
      new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
    )

  if (!trending?.length) return

  const topicIds = Array.from(new Set(trending.map((t) => t.topic_id)))
  await supabaseAdmin
    .from('topics')
    .update({ last_seen_at: new Date().toISOString() })
    .in('id', topicIds)
}
