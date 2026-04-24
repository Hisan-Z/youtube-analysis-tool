'use client'
import { useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { useRouter } from 'next/navigation'

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')

    const { error } = await supabase.auth.signInWithPassword({ email, password })

    if (error) {
      setError(error.message)
      setLoading(false)
      return
    }

    router.push('/')
    router.refresh()
  }

  return (
    <div className="min-h-screen bg-[#0C0A08] flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <img
            src="/logo.png"
            alt="IRAVAA"
            className="w-16 h-16 rounded-full mx-auto mb-4 object-cover
                       ring-4 ring-orange-500/30 shadow-[0_0_30px_rgba(249,115,22,0.2)]"
          />
          <h1 className="text-2xl font-bold text-white tracking-wide">IRAVAA Analytics</h1>
          <p className="text-[#7A5C3A] text-sm mt-1">Sign in to your account</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-sm text-[#A87B50] mb-1">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full px-3 py-2 bg-[#1A1208] border border-[#3D2A18] rounded-lg
                         text-white placeholder-[#4A3322] focus:outline-none
                         focus:border-orange-500/60 transition-colors"
              placeholder="you@example.com"
            />
          </div>

          <div>
            <label className="block text-sm text-[#A87B50] mb-1">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="w-full px-3 py-2 bg-[#1A1208] border border-[#3D2A18] rounded-lg
                         text-white placeholder-[#4A3322] focus:outline-none
                         focus:border-orange-500/60 transition-colors"
              placeholder="••••••••"
            />
          </div>

          {error && (
            <p className="text-red-400 text-sm">{error}</p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2 px-4 bg-orange-600 hover:bg-orange-500 text-white
                       rounded-lg font-medium transition-colors
                       disabled:opacity-50 disabled:cursor-not-allowed
                       shadow-[0_0_20px_rgba(249,115,22,0.3)]"
          >
            {loading ? 'Signing in…' : 'Sign In'}
          </button>
        </form>

        <p className="text-[#3D2A18] text-xs text-center mt-6">
          No account? Ask the owner to invite you.
        </p>
      </div>
    </div>
  )
}
