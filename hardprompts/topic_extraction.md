Given a JSON array of video objects, extract the core topics from each title.

## What counts as a topic
- Specific AI tools: "cursor ai", "windsurf", "claude", "v0", "bolt", "lovable", "replit"
- Specific frameworks or platforms: "n8n", "supabase", "vercel", "next.js", "react"
- Concepts: "vibe coding", "ai agents", "rag", "mcp", "prompt engineering", "fine tuning"
- Named AI models: "gpt-4", "gemini", "claude 3.5", "llama"
- Named products or releases: "cursor rules", "claude code", "github copilot"
- Content formats that indicate a niche trend: "speed build", "one shot", "live coding"

## Rules
- Output ONLY valid JSON. No markdown. No explanation. No preamble.
- Normalize all topics to lowercase and trimmed
- Merge synonyms: "claude ai" → "claude", "chat gpt" → "chatgpt"
- Skip generic filler: "how to", "tutorial", "beginners guide", "in 2025", "full course"
- Skip vague concepts: "ai", "coding", "programming" (too broad to be useful)
- Maximum {max_topics} topics per video
- If no specific topic found, return an empty array — never force topics

## Output format
[
  { "video_id": "abc123", "topics": ["cursor ai", "vibe coding"] },
  { "video_id": "def456", "topics": ["claude", "n8n", "automation"] },
  { "video_id": "ghi789", "topics": [] }
]