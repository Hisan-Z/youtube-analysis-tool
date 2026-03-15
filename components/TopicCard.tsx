import { formatNumber, formatRatio } from '@/lib/utils'

export interface TopicCardData {
  topic_id: string
  channel_count: number | null
  video_count: number | null
  total_views: number | null
  avg_performance_ratio: number | null
  topic_score: number | null
  is_trending: boolean
  top_video_id: string | null
  topics: {
    topic_name: string
    first_seen_at: string
    last_seen_at: string
  } | null
}

export function TopicCard({ topic, onClick }: { topic: TopicCardData; onClick?: () => void }) {
  return (
    <div
      onClick={onClick}
      className={`p-4 bg-slate-800 rounded-lg cursor-pointer hover:bg-slate-750 transition-colors
        ${topic.is_trending ? 'border border-green-900/50 hover:border-green-700/60' : 'border border-slate-700'}`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 mb-3">
        <div>
          <h3 className="font-semibold text-slate-100 capitalize">
            {topic.topics?.topic_name ?? '—'}
          </h3>
          {topic.is_trending && (
            <span className="text-xs text-green-400 font-medium">🔥 Trending</span>
          )}
        </div>
        <div className="text-right flex-shrink-0">
          <div className="text-xs text-slate-500">Score</div>
          <div className="text-lg font-bold text-green-400">
            {topic.topic_score?.toFixed(1) ?? '—'}
          </div>
        </div>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="bg-slate-700/50 rounded px-2 py-1.5">
          <div className="text-slate-500 mb-0.5">Channels</div>
          <div className="font-semibold text-slate-200">{topic.channel_count ?? 0}</div>
        </div>
        <div className="bg-slate-700/50 rounded px-2 py-1.5">
          <div className="text-slate-500 mb-0.5">Videos</div>
          <div className="font-semibold text-slate-200">{topic.video_count ?? 0}</div>
        </div>
        <div className="bg-slate-700/50 rounded px-2 py-1.5">
          <div className="text-slate-500 mb-0.5">Total Views</div>
          <div className="font-semibold text-slate-200">{formatNumber(topic.total_views)}</div>
        </div>
        <div className="bg-slate-700/50 rounded px-2 py-1.5">
          <div className="text-slate-500 mb-0.5">Avg Ratio</div>
          <div className="font-semibold text-blue-400">
            {formatRatio(topic.avg_performance_ratio)}
          </div>
        </div>
      </div>
    </div>
  )
}
