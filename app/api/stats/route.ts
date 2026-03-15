import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

// GET /api/stats — dashboard header counters
export async function GET() {
  const [
    { count: channels },
    { count: videos },
    { count: trending },
    { count: blowingUp },
  ] = await Promise.all([
    supabaseAdmin
      .from('channels')
      .select('id', { count: 'exact', head: true })
      .eq('is_active', true),
    supabaseAdmin.from('videos').select('id', { count: 'exact', head: true }),
    supabaseAdmin
      .from('topic_snapshots')
      .select('id', { count: 'exact', head: true })
      .eq('is_trending', true),
    supabaseAdmin
      .from('channel_snapshots')
      .select('id', { count: 'exact', head: true })
      .eq('is_blowing_up', true),
  ])

  const { data: lastSync } = await supabaseAdmin
    .from('channels')
    .select('last_synced_at')
    .not('last_synced_at', 'is', null)
    .order('last_synced_at', { ascending: false })
    .limit(1)
    .single()

  return NextResponse.json({
    active_channels: channels ?? 0,
    total_videos: videos ?? 0,
    trending_topics: trending ?? 0,
    blowing_up_channels: blowingUp ?? 0,
    last_synced_at: lastSync?.last_synced_at ?? null,
  })
}
