export function BlowingUpBanner({ count }: { count: number }) {
  if (count === 0) return null
  return (
    <div className="mb-4 p-3 bg-red-950/60 border border-red-800/60 rounded-lg flex items-center gap-2">
      <span className="text-lg">🚀</span>
      <p className="text-red-300 text-sm font-medium">
        {count} channel{count !== 1 ? 's' : ''} currently blowing up — Discord alerts sent
      </p>
    </div>
  )
}
