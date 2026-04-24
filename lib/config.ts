import * as fs from 'fs'
import * as path from 'path'
import * as yaml from 'js-yaml'
import type { TrackerArgs } from '@/types'

let cached: TrackerArgs | null = null

export function loadArgs(): TrackerArgs {
  if (cached) return cached

  const filePath = path.join(/*turbopackIgnore: true*/ process.cwd(), 'args', 'tracker.yaml')

  if (!fs.existsSync(filePath)) {
    throw new Error('args/tracker.yaml not found — required for tracker configuration')
  }

  const raw = fs.readFileSync(filePath, 'utf8')
  cached = yaml.load(raw) as TrackerArgs
  return cached
}
