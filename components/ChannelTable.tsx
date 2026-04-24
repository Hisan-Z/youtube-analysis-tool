'use client'
import { useState } from 'react'
import { UploadBadge } from './TierBadge'
import { formatNumber, timeAgo } from '@/lib/utils'
import { Trash2 } from 'lucide-react'

export interface ChannelRow {
  channel_id: string
  channel_name: string
  handle: string | null
  thumbnail_url: string | null
  subscriber_count: number | null
  upload_status: string | null
  upload_frequency_days: number | null
  avg_views_per_video: number | null
  is_active: boolean
  last_synced_at: string | null
}

interface ChannelTableProps {
  channels: ChannelRow[]
  onDelete: (channelId: string) => void
  onAdd: (urlOrId: string) => Promise<void>
  loading?: boolean
}

export function ChannelTable({ channels, onDelete, onAdd, loading }: ChannelTableProps) {
  const [input, setInput] = useState('')
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState('')

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault()
    if (!input.trim()) return
    setAdding(true)
    setAddError('')
    try {
      await onAdd(input.trim())
      setInput('')
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Failed to add channel')
    } finally {
      setAdding(false)
    }
  }

  return (
    <div>
      {/* Add channel form */}
      <form onSubmit={handleAdd} className="flex gap-2 mb-6">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="YouTube URL, @handle, or channel ID (UCxxx)"
          className="flex-1 px-3 py-2 bg-[#1A1208] border border-[#3D2A18] rounded-lg text-white
            placeholder:text-[#4A3322] focus:outline-none focus:border-orange-500/60 text-sm"
        />
        <button
          type="submit"
          disabled={adding || !input.trim()}
          className="px-4 py-2 bg-orange-600 text-white rounded-lg text-sm font-medium
            hover:bg-orange-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {adding ? 'Adding…' : '+ Add Channel'}
        </button>
      </form>

      {addError && (
        <p className="text-red-400 text-sm mb-4">{addError}</p>
      )}

      {/* Channels table */}
      {loading ? (
        <p className="text-slate-400 text-sm">Loading channels…</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 border-b border-slate-700">
                <th className="pb-2 pr-3 font-medium">Channel</th>
                <th className="pb-2 pr-3 font-medium">Subscribers</th>
                <th className="pb-2 pr-3 font-medium">Upload Status</th>
                <th className="pb-2 pr-3 font-medium">Avg Freq</th>
                <th className="pb-2 pr-3 font-medium">Avg Views</th>
                <th className="pb-2 pr-3 font-medium">Last Sync</th>
                <th className="pb-2 font-medium"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {channels.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    No channels yet. Add one above.
                  </td>
                </tr>
              )}
              {channels.map((ch) => {
                const ytUrl = ch.handle
                  ? `https://www.youtube.com/@${ch.handle.replace('@', '')}`
                  : `https://www.youtube.com/channel/${ch.channel_id}`
                return (
                  <tr key={ch.channel_id} className="hover:bg-slate-800/50">
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-2">
                        {ch.thumbnail_url ? (
                          <img src={ch.thumbnail_url} alt="" className="w-7 h-7 rounded-full" />
                        ) : (
                          <div className="w-7 h-7 rounded-full bg-slate-700" />
                        )}
                        <div>
                          <a
                            href={ytUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-slate-100 hover:text-white font-medium block"
                          >
                            {ch.channel_name}
                          </a>
                          {ch.handle && (
                            <span className="text-xs text-slate-500">
                              @{ch.handle.replace('@', '')}
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-300">
                      {formatNumber(ch.subscriber_count)}
                    </td>
                    <td className="py-2.5 pr-3">
                      {ch.upload_status ? (
                        <UploadBadge status={ch.upload_status} />
                      ) : (
                        <span className="text-slate-600 text-xs">—</span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-400 text-xs">
                      {ch.upload_frequency_days != null
                        ? `every ${ch.upload_frequency_days.toFixed(1)}d`
                        : '—'}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-300">
                      {formatNumber(ch.avg_views_per_video ?? null)}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-500 text-xs">
                      {timeAgo(ch.last_synced_at)}
                    </td>
                    <td className="py-2.5">
                      <button
                        onClick={() => onDelete(ch.channel_id)}
                        className="p-1 text-slate-600 hover:text-red-400 transition-colors"
                        title="Remove channel"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
