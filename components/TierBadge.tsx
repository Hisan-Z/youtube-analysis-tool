type Tier = 'VIRAL' | 'HOT' | 'ABOVE_AVG' | 'NORMAL' | string

const STYLES: Record<string, string> = {
  VIRAL: 'bg-red-600 text-white',
  HOT: 'bg-orange-500 text-white',
  ABOVE_AVG: 'bg-amber-600 text-white',
  NORMAL: 'bg-slate-600 text-slate-300',
}

const LABELS: Record<string, string> = {
  VIRAL: '🔥 VIRAL',
  HOT: '⚡ HOT',
  ABOVE_AVG: '📈 ABOVE AVG',
  NORMAL: 'NORMAL',
}

export function TierBadge({ tier }: { tier: Tier | null | undefined }) {
  if (!tier) return null
  const style = STYLES[tier] ?? 'bg-slate-600 text-slate-300'
  const label = LABELS[tier] ?? tier
  return (
    <span className={`inline-block px-2 py-0.5 rounded text-xs font-bold ${style}`}>
      {label}
    </span>
  )
}

type EngTier = 'HIGH' | 'GOOD' | 'LOW' | 'DEAD' | string

const ENG_STYLES: Record<string, string> = {
  HIGH: 'text-green-400',
  GOOD: 'text-orange-400',
  LOW: 'text-yellow-500',
  DEAD: 'text-slate-500',
}

export function EngagementDot({ tier }: { tier: EngTier | null | undefined }) {
  if (!tier) return null
  const color = ENG_STYLES[tier] ?? 'text-slate-500'
  return <span className={`text-xs font-medium ${color}`}>{tier}</span>
}

type UploadStatus = 'CONSISTENT' | 'SLOWING' | 'GOING_QUIET' | 'DEAD' | string

const UPLOAD_STYLES: Record<string, string> = {
  CONSISTENT: 'bg-green-900 text-green-300',
  SLOWING: 'bg-yellow-900 text-yellow-300',
  GOING_QUIET: 'bg-orange-900 text-orange-300',
  DEAD: 'bg-red-900 text-red-400',
}

export function UploadBadge({ status }: { status: UploadStatus | null | undefined }) {
  if (!status) return null
  const style = UPLOAD_STYLES[status] ?? 'bg-slate-700 text-slate-300'
  return (
    <span className={`inline-block px-2 py-0.5 rounded text-xs font-semibold ${style}`}>
      {status}
    </span>
  )
}
