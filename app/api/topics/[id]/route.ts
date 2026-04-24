import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'

// GET /api/topics/[id] — topic detail + all videos tagged with this topic
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params

  // Fetch topic
  const { data: topic, error: topicError } = await supabaseAdmin
    .from('topics')
    .select('*')
    .eq('id', id)
    .single()

  if (topicError || !topic) {
    return NextResponse.json({ error: 'Topic not found' }, { status: 404 })
  }

  // Get latest snapshot for this topic
  const { data: snapshot } = await supabaseAdmin
    .from('topic_snapshots')
    .select('*')
    .eq('topic_id', id)
    .order('snapshot_at', { ascending: false })
    .limit(1)
    .single()

  // Get video IDs for this topic
  const { data: vtRows } = await supabaseAdmin
    .from('video_topics')
    .select('video_id')
    .eq('topic_id', id)

  if (!vtRows?.length) {
    return NextResponse.json({ topic, snapshot, videos: [] })
  }

  const videoIds = vtRows.map((r) => r.video_id)

  // Fetch videos sorted by performance_ratio DESC
  const { data: videos, error: videosError } = await supabaseAdmin
    .from('videos')
    .select(
      `
      *,
      channels (channel_name, handle, thumbnail_url)
    `
    )
    .in('video_id', videoIds)
    .order('performance_ratio', { ascending: false })
    .limit(50)

  if (videosError) return NextResponse.json({ error: videosError.message }, { status: 500 })

  return NextResponse.json({ topic, snapshot, videos })
}
