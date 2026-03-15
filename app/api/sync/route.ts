import { NextResponse } from 'next/server'
import { runFullSync } from '@/lib/sync'
import { getAuthUserId } from '@/lib/supabase-server'

export async function POST() {
  const userId = await getAuthUserId()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const result = await runFullSync(userId)
  return NextResponse.json(result, { status: result.ok ? 200 : 500 })
}
