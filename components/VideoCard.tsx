import { TierBadge, EngagementDot } from './TierBadge'
import { TopicBadge } from './TopicBadge'
import { formatNumber, formatRatio, timeAgo } from '@/lib/utils'

export interface VideoCardData {
  video_id: string
  title: string | null
  thumbnail_url: string | null
  published_at: string | null
  view_count: number | null
  like_count: number | null
  comment_count: number | null
  performance_ratio: number | null
  performance_tier: string | null
  engagement_rate: number | null
  engagement_tier: string | null
  extracted_topics: string[] | null
  channels?: {
    channel_name: string
    handle: string | null
    thumbnail_url: string | null
  } | null
}

export function VideoCard({ video }: { video: VideoCardData }) {
  const ytUrl = `https://www.youtube.com/watch?v=${video.video_id}`
  const channelUrl = video.channels?.handle
    ? `https://www.youtube.com/@${video.channels.handle.replace('@', '')}`
    : null

  return (
    <div className="flex gap-3 p-3 bg-slate-800 rounded-lg hover:bg-slate-750 transition-colors">
      {/* Thumbnail */}
      <a href={ytUrl} target="_blank" rel="noopener noreferrer" className="flex-shrink-0">
        {video.thumbnail_url ? (
          <img
            src={video.thumbnail_url}
            alt=""
            className="w-28 h-16 object-cover rounded"
          />
        ) : (
          <div className="w-28 h-16 bg-slate-700 rounded flex items-center justify-center text-slate-500 text-xs">
            No thumb
          </div>
        )}
      </a>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-start gap-2 mb-1">
          <a
            href={ytUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm font-medium text-slate-100 hover:text-white line-clamp-2 flex-1"
          >
            {video.title ?? 'Untitled'}
          </a>
          <TierBadge tier={video.performance_tier} />
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
          {video.channels && (
            <a
              href={channelUrl ?? '#'}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-slate-200"
            >
              {video.channels.channel_name}
            </a>
          )}
          <span>{formatNumber(video.view_count)} views</span>
          <span className="font-semibold text-slate-300">{formatRatio(video.performance_ratio)}</span>
          {video.engagement_rate != null && (
            <>
              <span>{video.engagement_rate.toFixed(1)}% eng</span>
              <EngagementDot tier={video.engagement_tier} />
            </>
          )}
          <span>{timeAgo(video.published_at)}</span>
        </div>

        {/* Topic badges */}
        {video.extracted_topics && video.extracted_topics.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-1.5">
            {video.extracted_topics.slice(0, 5).map((t) => (
              <TopicBadge key={t} topic={t} />
            ))}
          </div>
        )}
      </div>

      {/* Ratio callout */}
      {video.performance_ratio != null && video.performance_ratio >= 1.5 && (
        <div className="flex-shrink-0 text-right">
          <div className="text-lg font-bold text-white">{formatRatio(video.performance_ratio)}</div>
          <div className="text-xs text-slate-500">vs avg</div>
        </div>
      )}
    </div>
  )
}
