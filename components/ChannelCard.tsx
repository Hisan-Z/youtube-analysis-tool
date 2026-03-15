import { formatNumber, formatRatio } from '@/lib/utils'

export interface ChannelBlowUpData {
  channel_id: string
  channel_name: string
  handle: string | null
  thumbnail_url: string | null
  subscriber_count: number | null
  snapshot: {
    blow_up_score: number | null
    sub_growth_rate: number | null
    subscriber_count: number | null
    snapshot_at: string
  } | null
  viral_video: {
    video_id: string
    title: string | null
    performance_ratio: number | null
  } | null
}

export function ChannelCard({ channel }: { channel: ChannelBlowUpData }) {
  const ytUrl = channel.handle
    ? `https://www.youtube.com/@${channel.handle.replace('@', '')}`
    : `https://www.youtube.com/channel/${channel.channel_id}`

  const subsNow = channel.snapshot?.subscriber_count ?? channel.subscriber_count ?? 0
  const growth = channel.snapshot?.sub_growth_rate ?? 0
  const score = channel.snapshot?.blow_up_score ?? 0

  return (
    <div className="p-4 bg-slate-800 rounded-lg border border-red-900/40 hover:border-red-700/60 transition-colors">
      <div className="flex items-center gap-3 mb-3">
        {/* Channel thumbnail */}
        {channel.thumbnail_url ? (
          <img
            src={channel.thumbnail_url}
            alt=""
            className="w-12 h-12 rounded-full object-cover"
          />
        ) : (
          <div className="w-12 h-12 rounded-full bg-slate-700 flex items-center justify-center text-slate-400 text-lg">
            📺
          </div>
        )}

        <div className="flex-1 min-w-0">
          <a
            href={ytUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-slate-100 hover:text-white block truncate"
          >
            {channel.channel_name}
          </a>
          {channel.handle && (
            <span className="text-xs text-slate-400">@{channel.handle.replace('@', '')}</span>
          )}
        </div>

        {/* Blow-up score callout */}
        <div className="text-right flex-shrink-0">
          <div className="text-xs text-slate-500 mb-0.5">Blow-up Score</div>
          <div className="text-xl font-bold text-red-400">{score.toFixed(1)}</div>
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-3 gap-3 text-center mb-3">
        <div>
          <div className="text-xs text-slate-500">Subscribers</div>
          <div className="text-sm font-semibold text-slate-200">{formatNumber(subsNow)}</div>
        </div>
        <div>
          <div className="text-xs text-slate-500">Growth</div>
          <div className="text-sm font-bold text-green-400">+{growth.toFixed(1)}%</div>
        </div>
        <div>
          <div className="text-xs text-slate-500">Viral Ratio</div>
          <div className="text-sm font-semibold text-orange-400">
            {formatRatio(channel.viral_video?.performance_ratio)}
          </div>
        </div>
      </div>

      {/* Viral video */}
      {channel.viral_video?.title && (
        <a
          href={`https://www.youtube.com/watch?v=${channel.viral_video.video_id}`}
          target="_blank"
          rel="noopener noreferrer"
          className="block text-xs text-slate-400 hover:text-slate-200 bg-slate-700/50 rounded px-2 py-1.5 truncate"
        >
          🔥 {channel.viral_video.title}
        </a>
      )}
    </div>
  )
}
