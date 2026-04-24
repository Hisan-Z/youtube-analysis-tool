'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@supabase/ssr'
import { BarChart2, Radio, ChevronRight, LogOut } from 'lucide-react'

const SECTIONS = [
  {
    id: 'tracker',
    href: '/dashboard',
    icon: Radio,
    title: 'YouTube Tracker',
    description: 'Monitor tracked channels, spot trending topics, and find outperforming videos across your niche.',
    badge: 'Live',
    badgeColor: 'bg-orange-500/20 text-orange-400',
    accent: 'from-orange-500/10 to-orange-600/5 border-orange-500/20 hover:border-orange-400/50',
    iconColor: 'text-orange-400',
    iconBg: 'bg-orange-500/10',
  },
  {
    id: 'analytics',
    href: '/analytics',
    icon: BarChart2,
    title: 'Iravaa Channel Analytics',
    description: 'Deep-dive analytics for the Iravaa channel — growth trends, video performance, and audience insights.',
    badge: 'Analytics',
    badgeColor: 'bg-amber-500/20 text-amber-400',
    accent: 'from-amber-500/10 to-amber-600/5 border-amber-500/20 hover:border-amber-400/50',
    iconColor: 'text-amber-400',
    iconBg: 'bg-amber-500/10',
  },
]

export default function HomePage() {
  const router = useRouter()
  const [userEmail, setUserEmail] = useState<string | null>(null)

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUserEmail(data.user?.email ?? null)
    })
  }, [])

  async function handleSignOut() {
    await supabase.auth.signOut()
    router.push('/login')
  }

  return (
    <div className="min-h-screen bg-[#0C0A08] flex flex-col">
      {/* Header */}
      <header className="border-b border-[#2A1F14] px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <img src="/logo.png" alt="IRAVAA" className="w-9 h-9 rounded-full object-cover ring-2 ring-orange-500/30" />
          <div>
            <h1 className="text-lg font-bold text-white tracking-wide">IRAVAA Analytics</h1>
            <p className="text-xs text-orange-900/80 mt-0.5 text-[#7A5C3A]">YouTube intelligence dashboard</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          {userEmail && (
            <span className="text-sm text-[#7A5C3A] hidden sm:block">{userEmail}</span>
          )}
          <button
            onClick={handleSignOut}
            className="flex items-center gap-1.5 text-sm text-[#7A5C3A] hover:text-orange-300 transition-colors"
          >
            <LogOut size={15} />
            Sign Out
          </button>
        </div>
      </header>

      {/* Main */}
      <main className="flex-1 flex flex-col items-center justify-center px-6 py-16">
        <div className="text-center mb-12">
          <img
            src="/logo.png"
            alt="IRAVAA"
            className="w-24 h-24 rounded-full mx-auto mb-5 object-cover
                       ring-4 ring-orange-500/30 shadow-[0_0_40px_rgba(249,115,22,0.2)]"
          />
          <h2 className="text-3xl font-bold text-white mb-2 tracking-tight">IRAVAA Analytics</h2>
          <p className="text-[#7A5C3A] text-base max-w-md mx-auto">
            Choose a section to get started.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 w-full max-w-2xl">
          {SECTIONS.map(({ id, href, icon: Icon, title, description, badge, badgeColor, accent, iconColor, iconBg }) => (
            <button
              key={id}
              onClick={() => router.push(href)}
              className={`
                relative text-left rounded-2xl border bg-gradient-to-br p-6
                transition-all duration-200 group cursor-pointer
                ${accent}
              `}
            >
              <div className="flex items-start justify-between mb-4">
                <div className={`p-2.5 rounded-xl ${iconBg} ${iconColor}`}>
                  <Icon size={22} />
                </div>
                <span className={`text-xs font-medium px-2 py-1 rounded-full ${badgeColor}`}>
                  {badge}
                </span>
              </div>

              <h3 className="text-lg font-semibold text-white mb-2">{title}</h3>
              <p className="text-sm text-[#7A5C3A] leading-relaxed">{description}</p>

              <div className={`flex items-center gap-1 mt-5 text-sm font-medium transition-colors text-[#7A5C3A] group-hover:${iconColor}`}>
                Open
                <ChevronRight size={16} className="group-hover:translate-x-0.5 transition-transform" />
              </div>
            </button>
          ))}
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#2A1F14] px-6 py-4 text-center">
        <p className="text-xs text-[#3D2A18]">IRAVAA Analytics — powered by YouTube Data API &amp; Gemini</p>
      </footer>
    </div>
  )
}
