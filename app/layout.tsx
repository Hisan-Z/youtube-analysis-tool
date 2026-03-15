import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'VibeCoding Tracker',
  description: 'YouTube niche intelligence dashboard — Vibe Coding channel monitor',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="bg-slate-900 text-slate-100 antialiased">{children}</body>
    </html>
  )
}
