// YouTube Data API v3 — uses playlistItems.list, never search.list
// Quota cost: channels.list=1, playlistItems.list=1, videos.list=1 per call

const YT_BASE = 'https://www.googleapis.com/youtube/v3'

function apiKey(): string {
  const key = process.env.YOUTUBE_API_KEY
  if (!key) throw new Error('YOUTUBE_API_KEY not set')
  return key
}

export interface ChannelStats {
  channelId: string
  channelName: string
  handle: string | null
  thumbnailUrl: string | null
  subscriberCount: number
  totalViewCount: number
  videoCount: number
  uploadsPlaylistId: string
}

// Full video data returned from a single videos.list call
export interface VideoFull {
  videoId: string
  title: string
  publishedAt: string
  thumbnailUrl: string | null
  durationSeconds: number
  viewCount: number
  likeCount: number
  commentCount: number
}

// getChannelStats — uses channels.list (1 quota unit)
export async function getChannelStats(channelId: string): Promise<ChannelStats | null> {
  const url =
    `${YT_BASE}/channels?part=snippet,statistics,contentDetails` +
    `&id=${channelId}&key=${apiKey()}`

  const res = await fetch(url)
  if (!res.ok) throw new Error(`YouTube channels.list failed: ${res.status}`)

  const data = await res.json()
  if (!data.items?.length) return null

  const item = data.items[0]
  return {
    channelId: item.id,
    channelName: item.snippet.title,
    handle: item.snippet.customUrl ?? null,
    thumbnailUrl: item.snippet.thumbnails?.default?.url ?? null,
    subscriberCount: parseInt(item.statistics.subscriberCount ?? '0', 10),
    totalViewCount: parseInt(item.statistics.viewCount ?? '0', 10),
    videoCount: parseInt(item.statistics.videoCount ?? '0', 10),
    uploadsPlaylistId: item.contentDetails.relatedPlaylists.uploads,
  }
}

// getLatestVideos — uses playlistItems.list (1 quota unit), NEVER search.list
export async function getLatestVideos(
  uploadsPlaylistId: string,
  maxResults = 10
): Promise<string[]> {
  const url =
    `${YT_BASE}/playlistItems?part=contentDetails` +
    `&playlistId=${uploadsPlaylistId}&maxResults=${maxResults}&key=${apiKey()}`

  const res = await fetch(url)
  if (!res.ok) throw new Error(`YouTube playlistItems.list failed: ${res.status}`)

  const data = await res.json()
  return (data.items ?? []).map(
    (item: { contentDetails: { videoId: string } }) => item.contentDetails.videoId
  )
}

// getVideoStats — uses videos.list (1 quota unit per batch of 50)
// Returns full video data: views, likes, comments + title, publishedAt, thumbnail, duration
export async function getVideoStats(videoIds: string[]): Promise<VideoFull[]> {
  if (!videoIds.length) return []

  const results: VideoFull[] = []
  const batchSize = 50

  for (let i = 0; i < videoIds.length; i += batchSize) {
    const batch = videoIds.slice(i, i + batchSize).join(',')
    const url =
      `${YT_BASE}/videos?part=snippet,statistics,contentDetails` +
      `&id=${batch}&key=${apiKey()}`

    const res = await fetch(url)
    if (!res.ok) throw new Error(`YouTube videos.list failed: ${res.status}`)

    const data = await res.json()
    for (const item of data.items ?? []) {
      results.push({
        videoId: item.id,
        title: item.snippet?.title ?? '',
        publishedAt: item.snippet?.publishedAt ?? '',
        thumbnailUrl: item.snippet?.thumbnails?.medium?.url ?? null,
        durationSeconds: parseDuration(item.contentDetails?.duration ?? 'PT0S'),
        viewCount: parseInt(item.statistics?.viewCount ?? '0', 10),
        likeCount: parseInt(item.statistics?.likeCount ?? '0', 10),
        commentCount: parseInt(item.statistics?.commentCount ?? '0', 10),
      })
    }
  }

  return results
}

// Parse ISO 8601 duration (PT1H2M3S) → seconds
function parseDuration(iso: string): number {
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/)
  if (!match) return 0
  return (
    parseInt(match[1] ?? '0') * 3600 +
    parseInt(match[2] ?? '0') * 60 +
    parseInt(match[3] ?? '0')
  )
}
