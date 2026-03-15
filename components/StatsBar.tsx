'use client'
import { useState, useEffect } from 'react'
import { formatNumber, timeAgo } from '@/lib/utils'

interface Stats {
  active_channels: number
  total_videos: number
  trending_topics: number
  blowing_up_channels: number
  last_synced_at: string | null
}

export function StatsBar() {
  const [stats, setStats] = useState<Stats | null>(null)

  useEffect(() => {
    fetch('/api/stats')
      .then((r) => r.json())
      .then(setStats)
      .catch(() => {/* silently hide bar on error */})
  }, [])

  if (!stats) return null

  return (
    <div className="border-b border-slate-800 bg-slate-900/50 px-6 py-2">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center gap-x-6 gap-y-1 text-xs text-slate-500">
        <span>
          <span className="text-slate-300 font-medium">{stats.active_channels}</span> channels
        </span>
        <span>
          <span className="text-slate-300 font-medium">{formatNumber(stats.total_videos)}</span>{' '}
          videos tracked
        </span>
        {stats.trending_topics > 0 && (
          <span>
            <span className="text-green-400 font-semibold">{stats.trending_topics}</span> trending
            topics
          </span>
        )}
        {stats.blowing_up_channels > 0 && (
          <span>
            <span className="text-red-400 font-semibold">{stats.blowing_up_channels}</span> blowing
            up 🚀
          </span>
        )}
        <span className="ml-auto">Last sync: {timeAgo(stats.last_synced_at)}</span>
      </div>
    </div>
  )
}
