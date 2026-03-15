import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { loadArgs } from '@/lib/config'
import { getAuthUserId } from '@/lib/supabase-server'

// GET /api/topics — topic snapshots sorted by topic_score DESC
// Query params:
//   trending — "true" (default) | "false" to include non-trending
//   limit    — max results (default from args.dashboard)
export async function GET(req: NextRequest) {
  const userId = await getAuthUserId()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const args = loadArgs()
  const { searchParams } = req.nextUrl

  const trendingOnly = searchParams.get('trending') !== 'false'
  const limit = Math.min(
    parseInt(searchParams.get('limit') ?? String(args.dashboard.max_trending_topics_shown)),
    100
  )

  // Get the most recent snapshot per topic, joined to topic name
  let query = supabaseAdmin
    .from('topic_snapshots')
    .select(
      `
      *,
      topics (topic_name, first_seen_at, last_seen_at)
    `
    )
    .eq('user_id', userId)
    .order('topic_score', { ascending: false })
    .order('snapshot_at', { ascending: false })
    .limit(limit)

  if (trendingOnly) query = query.eq('is_trending', true)

  const { data, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}
