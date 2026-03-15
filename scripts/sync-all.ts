// scripts/sync-all.ts
// Runs via GitHub Actions: npx tsx scripts/sync-all.ts
// Syncs all active users. Imports lib/ directly — no HTTP server needed.

import { createClient } from '@supabase/supabase-js'
import { runFullSync } from '../lib/sync'

async function main() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_KEY

  if (!supabaseUrl || !serviceKey) {
    console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_KEY')
    process.exit(1)
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  })

  // Get all distinct user_ids that have active channels
  const { data: rows, error } = await supabase
    .from('channels')
    .select('user_id')
    .eq('is_active', true)

  if (error) {
    console.error('Failed to fetch users:', error.message)
    process.exit(1)
  }

  const userIds = [...new Set((rows ?? []).map((r: { user_id: string }) => r.user_id))]
  console.log(`[cron] Found ${userIds.length} active user(s) to sync`)

  for (const userId of userIds) {
    console.log(`[cron] Syncing user ${userId}...`)
    const result = await runFullSync(userId)
    console.log(`[cron] User ${userId}: ${result.ok ? '✅' : '❌'} ${result.message}`)
  }

  console.log('[cron] All users synced.')
}

main().catch((err) => {
  console.error('[cron] Fatal error:', err)
  process.exit(1)
})
