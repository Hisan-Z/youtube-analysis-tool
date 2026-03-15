import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { getChannelStats } from '@/lib/youtube'
import { getAuthUserId } from '@/lib/supabase-server'

// GET /api/channels — list channels
// ?blowing_up=true → channels where latest snapshot is_blowing_up=true, with snapshot+viral video
export async function GET(req: NextRequest) {
  const userId = await getAuthUserId()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = req.nextUrl

  if (searchParams.get('blowing_up') === 'true') {
    // Get latest snapshots where is_blowing_up=true
    const { data: snaps, error: snapError } = await supabaseAdmin
      .from('channel_snapshots')
      .select('channel_id, subscriber_count, blow_up_score, sub_growth_rate, snapshot_at')
      .eq('user_id', userId)
      .eq('is_blowing_up', true)
      .order('snapshot_at', { ascending: false })
      .limit(200)

    if (snapError) return NextResponse.json({ error: snapError.message }, { status: 500 })

    // Deduplicate: keep only latest snapshot per channel
    const latestSnap: Record<string, (typeof snaps)[0]> = {}
    for (const snap of snaps ?? []) {
      if (!latestSnap[snap.channel_id]) latestSnap[snap.channel_id] = snap
    }

    const channelIds = Object.keys(latestSnap)
    if (!channelIds.length) return NextResponse.json([])

    const { data: channels, error: chError } = await supabaseAdmin
      .from('channels')
      .select('*')
      .in('channel_id', channelIds)
      .eq('user_id', userId)
      .eq('is_active', true)

    if (chError) return NextResponse.json({ error: chError.message }, { status: 500 })

    // Attach latest viral video per channel
    const result = await Promise.all(
      (channels ?? []).map(async (ch) => {
        const { data: viral } = await supabaseAdmin
          .from('videos')
          .select('video_id, title, performance_ratio')
          .eq('channel_id', ch.channel_id)
          .eq('user_id', userId)
          .eq('performance_tier', 'VIRAL')
          .order('performance_ratio', { ascending: false })
          .limit(1)

        return {
          ...ch,
          snapshot: latestSnap[ch.channel_id],
          viral_video: viral?.[0] ?? null,
        }
      })
    )

    return NextResponse.json(
      result.sort(
        (a, b) => (b.snapshot?.blow_up_score ?? 0) - (a.snapshot?.blow_up_score ?? 0)
      )
    )
  }

  const { data, error } = await supabaseAdmin
    .from('channels')
    .select('*')
    .eq('user_id', userId)
    .order('last_synced_at', { ascending: false })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

// POST /api/channels — add channel by YouTube URL, @handle, or channel ID
export async function POST(req: NextRequest) {
  const userId = await getAuthUserId()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let body: { url_or_id?: string }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const input = body.url_or_id?.trim()
  if (!input) {
    return NextResponse.json({ error: 'url_or_id is required' }, { status: 400 })
  }

  let channelId: string | null
  try {
    channelId = await resolveChannelId(input)
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to resolve channel' },
      { status: 500 }
    )
  }

  if (!channelId) {
    return NextResponse.json(
      { error: 'Could not resolve a YouTube channel ID from the input' },
      { status: 400 }
    )
  }

  // Check if already actively tracked by this user
  const { data: existing } = await supabaseAdmin
    .from('channels')
    .select('channel_id, is_active')
    .eq('channel_id', channelId)
    .eq('user_id', userId)
    .single()

  if (existing?.is_active) {
    return NextResponse.json({ error: 'Channel is already being tracked' }, { status: 409 })
  }

  // Fetch full stats + uploads_playlist_id — stored once on add, never re-fetched
  let stats
  try {
    stats = await getChannelStats(channelId)
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'YouTube API error' },
      { status: 502 }
    )
  }

  if (!stats) {
    return NextResponse.json({ error: 'Channel not found on YouTube' }, { status: 404 })
  }

  const { data, error } = await supabaseAdmin
    .from('channels')
    .upsert(
      {
        channel_id: channelId,
        user_id: userId,
        channel_name: stats.channelName,
        handle: stats.handle,
        thumbnail_url: stats.thumbnailUrl,
        subscriber_count: stats.subscriberCount,
        uploads_playlist_id: stats.uploadsPlaylistId,
        is_active: true,
        added_at: new Date().toISOString(),
      },
      { onConflict: 'channel_id,user_id' }
    )
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data, { status: 201 })
}

// Resolve YouTube URL / @handle / channel ID → UCxxx channel ID
async function resolveChannelId(input: string): Promise<string | null> {
  const apiKey = process.env.YOUTUBE_API_KEY
  if (!apiKey) throw new Error('YOUTUBE_API_KEY not set')

  // Direct channel ID: UCxxxxxxxxxxxxxxxxxxxxxxxx (24 chars after UC)
  if (/^UC[\w-]{22}$/.test(input)) return input

  // URL with /channel/UCxxx
  const channelMatch = input.match(/youtube\.com\/channel\/(UC[\w-]{22})/)
  if (channelMatch) return channelMatch[1]

  // URL with /@handle or bare @handle
  let handle = ''
  const handleUrlMatch = input.match(/youtube\.com\/@([\w.-]+)/)
  if (handleUrlMatch) {
    handle = handleUrlMatch[1]
  } else if (input.startsWith('@')) {
    handle = input.slice(1)
  }

  if (handle) {
    const url =
      `https://www.googleapis.com/youtube/v3/channels` +
      `?part=id&forHandle=${encodeURIComponent(handle)}&key=${apiKey}`
    const res = await fetch(url)
    if (!res.ok) throw new Error(`YouTube API error: ${res.status}`)
    const data = await res.json()
    return data.items?.[0]?.id ?? null
  }

  return null
}
