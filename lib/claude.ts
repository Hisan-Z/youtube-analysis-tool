// Topic extraction via Gemini API — one batch call per sync, never per video
// Prompt loaded from hardprompts/topic_extraction.md at runtime
import * as fs from 'fs'
import * as path from 'path'
import type { TrackerArgs } from '@/types'

export interface VideoTopicResult {
  video_id: string
  topics: string[]
}

export async function extractTopics(
  videos: Array<{ video_id: string; title: string }>,
  args: TrackerArgs
): Promise<VideoTopicResult[]> {
  if (!videos.length) return []

  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) throw new Error('GEMINI_API_KEY not set')

  // Load prompt template from GOTCHA layer
  const promptPath = path.join(/*turbopackIgnore: true*/ process.cwd(), args.claude.hardprompt_file)
  if (!fs.existsSync(promptPath)) {
    throw new Error(`hardprompts/topic_extraction.md not found at: ${promptPath}`)
  }

  const promptTemplate = fs.readFileSync(promptPath, 'utf8')
  // Inject {max_topics} from args at runtime
  const systemPrompt = promptTemplate.replace(
    '{max_topics}',
    String(args.topics.max_topics_per_video)
  )

  const allResults: VideoTopicResult[] = []

  // Batch titles — one API call per batch (default: max 200 titles)
  for (let i = 0; i < videos.length; i += args.claude.max_titles_per_batch) {
    const batch = videos.slice(i, i + args.claude.max_titles_per_batch)
    const userContent = JSON.stringify(
      batch.map((v) => ({ video_id: v.video_id, title: v.title }))
    )

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${args.claude.model}:generateContent?key=${apiKey}`

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userContent }] }],
        generationConfig: { maxOutputTokens: args.claude.max_tokens },
      }),
    })

    if (!res.ok) {
      const err = await res.text()
      throw new Error(`Gemini API failed: ${res.status} — ${err}`)
    }

    const data = await res.json()
    const rawText: string = data.candidates?.[0]?.content?.parts?.[0]?.text ?? ''

    // Strip markdown code fences if Gemini wraps JSON in ```json ... ```
    const cleaned = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim()

    let parsed: VideoTopicResult[]
    try {
      parsed = JSON.parse(cleaned)
    } catch {
      throw new Error(`Gemini returned invalid JSON: ${rawText.slice(0, 200)}`)
    }

    allResults.push(...parsed)
  }

  return allResults
}
