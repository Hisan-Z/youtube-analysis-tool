'use client'
import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { VideoCard, type VideoCardData } from '@/components/VideoCard'
import { formatNumber, formatRatio, timeAgo } from '@/lib/utils'
import { ArrowLeft } from 'lucide-react'

interface TopicDetail {
  topic: {
    id: string
    topic_name: string
    first_seen_at: string
    last_seen_at: string
  }
  snapshot: {
    channel_count: number | null
    video_count: number | null
    total_views: number | null
    avg_performance_ratio: number | null
    topic_score: number | null
    is_trending: boolean
    snapshot_at: string
  } | null
  videos: VideoCardData[]
}

export default function TopicPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const [data, setData] = useState<TopicDetail | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch(`/api/topics/${id}`)
      .then((r) => r.json())
      .then(setData)
      .finally(() => setLoading(false))
  }, [id])

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <p className="text-slate-400">Loading…</p>
      </div>
    )
  }

  if (!data?.topic) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <p className="text-slate-400">Topic not found.</p>
      </div>
    )
  }

  const { topic, snapshot, videos } = data

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100">
      <div className="max-w-5xl mx-auto px-6 py-8">
        {/* Back button */}
        <button
          onClick={() => router.back()}
          className="flex items-center gap-2 text-slate-400 hover:text-slate-200 text-sm mb-6 transition-colors"
        >
          <ArrowLeft size={16} />
          Back to dashboard
        </button>

        {/* Topic header */}
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <h1 className="text-2xl font-bold text-white capitalize">
                {topic.topic_name}
              </h1>
              {snapshot?.is_trending && (
                <span className="px-2 py-0.5 bg-green-900 text-green-300 rounded text-sm font-semibold">
                  🔥 Trending
                </span>
              )}
            </div>
            <p className="text-sm text-slate-500">
              First seen {timeAgo(topic.first_seen_at)} · Last seen {timeAgo(topic.last_seen_at)}
            </p>
          </div>
          {snapshot?.topic_score != null && (
            <div className="text-right flex-shrink-0 bg-slate-800 rounded-lg px-4 py-3">
              <div className="text-xs text-slate-500 mb-0.5">Topic Score</div>
              <div className="text-2xl font-bold text-green-400">
                {snapshot.topic_score.toFixed(1)}
              </div>
            </div>
          )}
        </div>

        {/* Stats */}
        {snapshot && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
            {[
              { label: 'Channels', value: String(snapshot.channel_count ?? 0) },
              { label: 'Videos', value: String(snapshot.video_count ?? 0) },
              { label: 'Total Views', value: formatNumber(snapshot.total_views) },
              { label: 'Avg Ratio', value: formatRatio(snapshot.avg_performance_ratio) },
            ].map((stat) => (
              <div key={stat.label} className="bg-slate-800 rounded-lg p-4 text-center">
                <div className="text-xs text-slate-500 mb-1">{stat.label}</div>
                <div className="text-xl font-bold text-slate-100">{stat.value}</div>
              </div>
            ))}
          </div>
        )}

        {/* Videos */}
        <h2 className="text-lg font-semibold mb-3">
          Videos tagged with &ldquo;{topic.topic_name}&rdquo;
        </h2>
        {videos.length === 0 ? (
          <p className="text-slate-500 text-sm">No videos found for this topic yet.</p>
        ) : (
          <div className="flex flex-col gap-2">
            {videos.map((v) => (
              <VideoCard key={v.video_id} video={v} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
