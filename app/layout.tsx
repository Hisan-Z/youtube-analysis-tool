import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'IRAVAA Analytics',
  description: 'YouTube niche intelligence dashboard — IRAVAA channel analytics',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="bg-slate-900 text-slate-100 antialiased">{children}</body>
    </html>
  )
}
