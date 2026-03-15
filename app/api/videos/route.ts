import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { loadArgs } from '@/lib/config'
import { getAuthUserId } from '@/lib/supabase-server'

// GET /api/videos — videos with optional filters, sorted by performance_ratio DESC
// Query params:
//   tier        — VIRAL | HOT | ABOVE_AVG | NORMAL
//   channel_id  — filter by channel
//   recent      — only videos from last N hours (e.g. recent=24)
//   limit       — max results (default from args.dashboard)
export async function GET(req: NextRequest) {
  const userId = await getAuthUserId()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const args = loadArgs()
  const { searchParams } = req.nextUrl

  const tier = searchParams.get('tier')
  const channelId = searchParams.get('channel_id')
  const recentHours = searchParams.get('recent')
  const limit = Math.min(
    parseInt(searchParams.get('limit') ?? String(args.dashboard.max_outperforming_videos_shown)),
    200
  )

  let query = supabaseAdmin
    .from('videos')
    .select(
      `
      *,
      channels (channel_name, handle, thumbnail_url)
    `
    )
    .eq('user_id', userId)
    .not('performance_ratio', 'is', null)
    .order('performance_ratio', { ascending: false })
    .limit(limit)

  if (tier) query = query.eq('performance_tier', tier)
  if (channelId) query = query.eq('channel_id', channelId)
  if (recentHours) {
    const cutoff = new Date(
      Date.now() - parseInt(recentHours) * 60 * 60 * 1000
    ).toISOString()
    query = query.gte('published_at', cutoff)
  }

  const { data, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}
