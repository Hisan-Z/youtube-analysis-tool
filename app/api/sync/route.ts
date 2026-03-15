import { NextResponse } from 'next/server'
import { runFullSync } from '@/lib/sync'

// POST /api/sync — manual sync trigger (no auth — single-user app)
export async function POST() {
  const result = await runFullSync()
  return NextResponse.json(result, { status: result.ok ? 200 : 500 })
}
