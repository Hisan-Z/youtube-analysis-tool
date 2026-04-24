'use client'
import { useRouter } from 'next/navigation'
import { ArrowLeft, BarChart2, TrendingUp, Users, Video } from 'lucide-react'

const ANALYTICS_SECTIONS = [
  { icon: TrendingUp, label: 'Growth Trends',     description: 'Subscriber & view count over time',           color: 'text-orange-400', bg: 'bg-orange-500/10', border: 'border-orange-500/20' },
  { icon: Video,      label: 'Video Performance', description: 'Top videos by views, likes & retention',       color: 'text-amber-400',  bg: 'bg-amber-500/10',  border: 'border-amber-500/20'  },
  { icon: Users,      label: 'Audience Insights', description: 'Demographics, watch time & geography',         color: 'text-yellow-400', bg: 'bg-yellow-500/10', border: 'border-yellow-500/20' },
  { icon: BarChart2,  label: 'Upload Frequency',  description: 'Posting consistency & cadence analysis',       color: 'text-orange-300', bg: 'bg-orange-400/10', border: 'border-orange-400/20' },
]

export default function AnalyticsPage() {
  const router = useRouter()

  return (
    <div className="min-h-screen bg-[#0C0A08] flex flex-col">
      {/* Header */}
      <header className="border-b border-[#2A1F14] px-6 py-4 flex items-center gap-4">
        <button
          onClick={() => router.push('/')}
          className="flex items-center gap-1.5 text-sm text-[#7A5C3A] hover:text-orange-300 transition-colors"
        >
          <ArrowLeft size={16} />
          Home
        </button>
        <div className="h-4 w-px bg-[#2A1F14]" />
        <img src="/logo.png" alt="IRAVAA" className="w-7 h-7 rounded-full object-cover ring-1 ring-orange-500/30" />
        <div>
          <h1 className="text-lg font-semibold text-white tracking-wide">IRAVAA Analytics</h1>
          <p className="text-xs text-[#7A5C3A] mt-0.5">Iravaa Channel — performance &amp; insights</p>
        </div>
      </header>

      {/* Main */}
      <main className="flex-1 px-6 py-10 max-w-4xl mx-auto w-full">
        {/* Coming soon banner */}
        <div className="rounded-2xl border border-dashed border-[#3D2A18] bg-[#1A1208] px-6 py-10 text-center mb-10">
          <div className="flex justify-center mb-4">
            <img
              src="/logo.png"
              alt="IRAVAA"
              className="w-16 h-16 rounded-full object-cover ring-4 ring-orange-500/30 shadow-[0_0_30px_rgba(249,115,22,0.2)]"
            />
          </div>
          <h2 className="text-lg font-semibold text-white mb-2">Analytics coming soon</h2>
          <p className="text-sm text-[#7A5C3A] max-w-sm mx-auto">
            Connect the Iravaa channel via the YouTube API to start seeing data here.
          </p>
        </div>

        {/* Feature placeholders */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {ANALYTICS_SECTIONS.map(({ icon: Icon, label, description, color, bg, border }) => (
            <div
              key={label}
              className={`rounded-xl border ${border} bg-[#1A1208] p-5 flex items-start gap-4`}
            >
              <div className={`p-2.5 rounded-lg ${bg} shrink-0`}>
                <Icon size={20} className={color} />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white mb-1">{label}</h3>
                <p className="text-xs text-[#7A5C3A] leading-relaxed">{description}</p>
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  )
}
