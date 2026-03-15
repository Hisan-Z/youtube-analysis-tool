import { NextRequest, NextResponse } from 'next/server'
import { runFullSync } from '@/lib/sync'

// GET /api/cron/sync — Vercel Cron endpoint
// Protected by CRON_SECRET header (set in vercel.json + Vercel env vars)
export async function GET(req: NextRequest) {
  const secret =
    req.headers.get('x-cron-secret') ??
    req.nextUrl.searchParams.get('cron_secret')

  if (!process.env.CRON_SECRET || secret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  const result = await runFullSync()
  return NextResponse.json(result, { status: result.ok ? 200 : 500 })
}
