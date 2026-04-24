'use client'
import { useState, useEffect, useCallback } from 'react'
import { RefreshCw, Home } from 'lucide-react'
import { VideoCard, type VideoCardData } from '@/components/VideoCard'
import { ChannelCard, type ChannelBlowUpData } from '@/components/ChannelCard'
import { TopicCard, type TopicCardData } from '@/components/TopicCard'
import { ChannelTable, type ChannelRow } from '@/components/ChannelTable'
import { StatsBar } from '@/components/StatsBar'
import { BlowingUpBanner } from '@/components/BlowingUpBanner'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@supabase/ssr'

type Tab = 'blowingup' | 'trending' | 'outperforming' | 'recent' | 'channels'

const TABS: { id: Tab; label: string }[] = [
  { id: 'blowingup', label: '🚀 Blowing Up' },
  { id: 'trending', label: '🔥 Trending Topics' },
  { id: 'outperforming', label: '📈 Outperforming' },
  { id: 'recent', label: '🆕 Recent Uploads' },
  { id: 'channels', label: '⚙️ Channel Manager' },
]

export default function DashboardPage() {
  const router = useRouter()
  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  async function handleSignOut() {
    await supabase.auth.signOut()
    router.push('/login')
  }

  const [activeTab, setActiveTab] = useState<Tab>('blowingup')
  const [syncing, setSyncing] = useState(false)
  const [syncMsg, setSyncMsg] = useState('')

  // Per-tab data
  const [blowingUp, setBlowingUp] = useState<ChannelBlowUpData[]>([])
  const [trending, setTrending] = useState<TopicCardData[]>([])
  const [outperforming, setOutperforming] = useState<VideoCardData[]>([])
  const [recent, setRecent] = useState<VideoCardData[]>([])
  const [channels, setChannels] = useState<ChannelRow[]>([])
  const [loading, setLoading] = useState(false)
  const [outperformingDays, setOutperformingDays] = useState<number | null>(30)

  const fetchTab = useCallback(async (tab: Tab) => {
    setLoading(true)
    try {
      switch (tab) {
        case 'blowingup': {
          const res = await fetch('/api/channels?blowing_up=true')
          const d = await res.json()
          setBlowingUp(Array.isArray(d) ? d : [])
          break
        }
        case 'trending': {
          const res = await fetch('/api/topics')
          const d = await res.json()
          setTrending(Array.isArray(d) ? d : [])
          break
        }
        case 'outperforming': {
          const recentParam = outperformingDays ? `&recent=${outperformingDays * 24}` : ''
          const res = await fetch(`/api/videos?limit=50${recentParam}`)
          const d = await res.json()
          setOutperforming(Array.isArray(d) ? d : [])
          break
        }
        case 'recent': {
          const res = await fetch('/api/videos?recent=24&limit=50')
          const d = await res.json()
          setRecent(Array.isArray(d) ? d : [])
          break
        }
        case 'channels': {
          const res = await fetch('/api/channels')
          const d = await res.json()
          setChannels(Array.isArray(d) ? d : [])
          break
        }
      }
    } finally {
      setLoading(false)
    }
  }, [outperformingDays])

  useEffect(() => {
    fetchTab(activeTab)
  }, [activeTab, fetchTab])

  useEffect(() => {
    if (activeTab === 'outperforming') fetchTab('outperforming')
  }, [outperformingDays])

  // Auto-refresh Recent Uploads every 5 minutes so stale (>24h) videos disappear
  useEffect(() => {
    if (activeTab !== 'recent') return
    const interval = setInterval(() => fetchTab('recent'), 5 * 60 * 1000)
    return () => clearInterval(interval)
  }, [activeTab, fetchTab])

  async function handleSync() {
    setSyncing(true)
    setSyncMsg('')
    try {
      const res = await fetch('/api/sync', { method: 'POST' })
      const data = await res.json()
      setSyncMsg(data.ok ? '✅ Sync complete' : `❌ ${data.message}`)
      fetchTab(activeTab)
    } finally {
      setSyncing(false)
      setTimeout(() => setSyncMsg(''), 4000)
    }
  }

  async function handleAddChannel(urlOrId: string) {
    const res = await fetch('/api/channels', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url_or_id: urlOrId }),
    })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error ?? 'Failed to add channel')
    fetchTab('channels')
  }

  async function handleDeleteChannel(channelId: string) {
    if (!confirm('Remove this channel?')) return
    await fetch(`/api/channels/${channelId}`, { method: 'DELETE' })
    fetchTab('channels')
  }

  return (
    <div className="min-h-screen bg-[#0C0A08] text-[#F5EDD8]">
      {/* Header */}
      <div className="border-b border-[#2A1F14] px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => router.push('/')}
              className="flex items-center gap-1.5 text-[#7A5C3A] hover:text-orange-300 transition-colors"
              title="Home"
            >
              <Home size={16} />
            </button>
            <div className="h-4 w-px bg-[#2A1F14]" />
            <img src="/logo.png" alt="IRAVAA" className="w-7 h-7 rounded-full object-cover ring-1 ring-orange-500/30" />
            <div>
              <h1 className="text-lg font-bold text-white tracking-wide">IRAVAA Analytics</h1>
              <p className="text-xs text-[#7A5C3A] mt-0.5">YouTube Tracker</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {syncMsg && <span className="text-sm text-[#A87B50]">{syncMsg}</span>}
            <button
              onClick={handleSignOut}
              className="px-3 py-2 text-[#7A5C3A] hover:text-orange-300 text-sm transition-colors"
            >
              Sign Out
            </button>
            <button
              onClick={handleSync}
              disabled={syncing}
              className="flex items-center gap-2 px-4 py-2 bg-orange-600 hover:bg-orange-500
                text-white rounded-lg text-sm font-medium transition-colors
                disabled:opacity-50 disabled:cursor-not-allowed
                shadow-[0_0_15px_rgba(249,115,22,0.25)]"
            >
              <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
              {syncing ? 'Syncing…' : 'Sync Now'}
            </button>
          </div>
        </div>
      </div>

      {/* Stats bar */}
      <StatsBar />

      {/* Tabs */}
      <div className="border-b border-[#2A1F14] px-6">
        <div className="max-w-7xl mx-auto flex gap-1">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-3 text-sm font-medium transition-colors border-b-2 -mb-px
                ${activeTab === tab.id
                  ? 'border-orange-500 text-white'
                  : 'border-transparent text-[#7A5C3A] hover:text-[#C9864A]'
                }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab content */}
      <div className="max-w-7xl mx-auto px-6 py-6">
        {loading && (
          <p className="text-[#7A5C3A] text-sm mb-4">Loading…</p>
        )}

        {/* ── Blowing Up ── */}
        {activeTab === 'blowingup' && (
          <div>
            <BlowingUpBanner count={blowingUp.length} />
            <h2 className="text-lg font-semibold mb-4">
              Channels Blowing Up
              <span className="ml-2 text-sm text-[#7A5C3A] font-normal">
                — ranked by blow-up score
              </span>
            </h2>
            {!loading && blowingUp.length === 0 && (
              <p className="text-[#7A5C3A] text-sm">
                No channels currently blowing up. Run a sync to check.
              </p>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {blowingUp.map((ch) => (
                <ChannelCard key={ch.channel_id} channel={ch} />
              ))}
            </div>
          </div>
        )}

        {/* ── Trending Topics ── */}
        {activeTab === 'trending' && (
          <div>
            <h2 className="text-lg font-semibold mb-4">
              Trending Topics
              <span className="ml-2 text-sm text-[#7A5C3A] font-normal">
                — ranked by topic score
              </span>
            </h2>
            {!loading && trending.length === 0 && (
              <p className="text-[#7A5C3A] text-sm">
                No trending topics yet. Topics appear after topics are extracted and scored.
              </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {trending.map((t, i) => (
                <TopicCard
                  key={i}
                  topic={t}
                  onClick={() => router.push(`/topics/${t.topic_id}`)}
                />
              ))}
            </div>
          </div>
        )}

        {/* ── Outperforming ── */}
        {activeTab === 'outperforming' && (
          <div>
            <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
              <h2 className="text-lg font-semibold">
                Outperforming Videos
                <span className="ml-2 text-sm text-[#7A5C3A] font-normal">
                  — VIRAL → HOT → ABOVE AVG, sorted by ratio
                </span>
              </h2>
              <div className="flex items-center gap-1 text-sm">
                {([7, 30, 90, null] as (number | null)[]).map((d) => (
                  <button
                    key={String(d)}
                    onClick={() => setOutperformingDays(d)}
                    className={`px-3 py-1 rounded-md transition-colors ${
                      outperformingDays === d
                        ? 'bg-orange-600 text-white'
                        : 'bg-[#1A1208] text-[#A87B50] hover:bg-[#2A1F14] border border-[#3D2A18]'
                    }`}
                  >
                    {d ? `${d}d` : 'All time'}
                  </button>
                ))}
              </div>
            </div>
            {!loading && outperforming.length === 0 && (
              <p className="text-[#7A5C3A] text-sm">
                No scored videos yet. Run a sync first.
              </p>
            )}
            <div className="flex flex-col gap-2">
              {outperforming.map((v) => (
                <VideoCard key={v.video_id} video={v} />
              ))}
            </div>
          </div>
        )}

        {/* ── Recent Uploads ── */}
        {activeTab === 'recent' && (
          <div>
            <h2 className="text-lg font-semibold mb-4">
              Recent Uploads
              <span className="ml-2 text-sm text-[#7A5C3A] font-normal">
                — last 24h, newest first
              </span>
            </h2>
            {!loading && recent.length === 0 && (
              <p className="text-[#7A5C3A] text-sm">
                No uploads in the last 24h. Run a sync to check.
              </p>
            )}
            <div className="flex flex-col gap-2">
              {recent
                .sort(
                  (a, b) =>
                    new Date(b.published_at ?? 0).getTime() -
                    new Date(a.published_at ?? 0).getTime()
                )
                .map((v) => (
                  <VideoCard key={v.video_id} video={v} />
                ))}
            </div>
          </div>
        )}

        {/* ── Channel Manager ── */}
        {activeTab === 'channels' && (
          <div>
            <h2 className="text-lg font-semibold mb-4">
              Channel Manager
              <span className="ml-2 text-sm text-[#7A5C3A] font-normal">
                — {channels.filter((c) => c.is_active).length} active channels
              </span>
            </h2>
            <ChannelTable
              channels={channels.filter((c) => c.is_active)}
              onDelete={handleDeleteChannel}
              onAdd={handleAddChannel}
              loading={loading}
            />
          </div>
        )}
      </div>
    </div>
  )
}
