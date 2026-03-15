export function TopicBadge({ topic }: { topic: string }) {
  return (
    <span className="inline-block px-2 py-0.5 bg-slate-700 text-slate-300 rounded-full text-xs hover:bg-slate-600 transition-colors">
      {topic}
    </span>
  )
}
