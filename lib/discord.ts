// Discord webhook alerts — always logs to alerts_log, always deduplicates
import { supabaseAdmin } from './supabase'

export interface ChannelBlowUpPayload {
  channelName: string
  handle: string | null
  subsPrev: number
  subsNow: number
  subGrowthRate: number
  intervalHours: number
  videoTitle: string
  performanceRatio: number
  blowUpScore: number
}

export interface TopicTrendingPayload {
  topicName: string
  channelCount: number
  avgPerformanceRatio: number
  topVideoTitle: string
  topChannelName: string
  topRatio: number
  topicScore: number
  handles: string[]
}

export async function sendChannelBlowUpAlert(
  channelId: string,
  payload: ChannelBlowUpPayload,
  webhookUrl: string,
  userId: string
): Promise<void> {
  const message = [
    `🚀 CHANNEL BLOWING UP`,
    ``,
    `📺 ${payload.channelName}`,
    `👥 Subs: ${payload.subsPrev.toLocaleString()} → ${payload.subsNow.toLocaleString()} (+${payload.subGrowthRate.toFixed(1)}% in ${payload.intervalHours}h)`,
    `🔥 Viral Video: "${payload.videoTitle}" (${payload.performanceRatio.toFixed(1)}x avg)`,
    `📊 Blow Up Score: ${payload.blowUpScore.toFixed(2)}`,
    `🔗 https://youtube.com/@${payload.handle ?? channelId}`,
    ``,
    `Triggered by: VibeCoding Tracker`,
  ].join('\n')

  await postToDiscord(webhookUrl, message)

  await supabaseAdmin.from('alerts_log').insert({
    channel_id: channelId,
    alert_type: 'blowing_up',
    payload: payload as unknown as Record<string, unknown>,
    user_id: userId,
  })
}

export async function sendTopicTrendingAlert(
  topicId: string,
  payload: TopicTrendingPayload,
  webhookUrl: string,
  userId: string
): Promise<void> {
  const handleList = payload.handles
    .slice(0, 5)
    .map((h) => `@${h}`)
    .join(', ')

  const message = [
    `🔥 TOPIC GOING VIRAL`,
    ``,
    `📌 Topic: "${payload.topicName}"`,
    `📺 Covered by: ${payload.channelCount} channels this week`,
    `📈 Avg performance: ${payload.avgPerformanceRatio.toFixed(1)}x channel averages`,
    `🏆 Top video: "${payload.topVideoTitle}" by ${payload.topChannelName} (${payload.topRatio.toFixed(1)}x)`,
    `📊 Topic Score: ${payload.topicScore.toFixed(2)}`,
    `🎯 Channels: ${handleList}`,
    ``,
    `Triggered by: VibeCoding Tracker`,
  ].join('\n')

  await postToDiscord(webhookUrl, message)

  await supabaseAdmin.from('alerts_log').insert({
    topic_id: topicId,
    alert_type: 'topic_trending',
    payload: payload as unknown as Record<string, unknown>,
    user_id: userId,
  })
}

async function postToDiscord(webhookUrl: string, content: string): Promise<void> {
  const res = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content }),
  })

  if (!res.ok) {
    throw new Error(`Discord webhook POST failed: ${res.status}`)
  }
}

// Check alerts_log for a recent duplicate within the dedup window
export async function hasRecentAlert(
  channelId: string | null,
  topicId: string | null,
  alertType: 'blowing_up' | 'topic_trending',
  dedupHours: number,
  userId: string
): Promise<boolean> {
  const cutoff = new Date(Date.now() - dedupHours * 60 * 60 * 1000).toISOString()

  let query = supabaseAdmin
    .from('alerts_log')
    .select('id')
    .eq('alert_type', alertType)
    .eq('user_id', userId)
    .gte('triggered_at', cutoff)
    .limit(1)

  if (channelId) query = query.eq('channel_id', channelId)
  if (topicId) query = query.eq('topic_id', topicId)

  const { data } = await query
  return (data?.length ?? 0) > 0
}
