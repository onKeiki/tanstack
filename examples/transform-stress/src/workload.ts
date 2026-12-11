/** The workload every run shares: synthetic leads, a classification prompt, and its ground truth. */
export const SIZES = [50, 200, 500, 1000, 5000] as const
export const CHUNK_SIZES = [1, 10, 25, 50, 100, 200] as const
export const USER_COUNTS = [1, 2, 4] as const
export const MODELS = ['openai/gpt-4o-mini', 'openai/gpt-4.1-nano', 'google/gemini-2.5-flash-lite'] as const

export type Segment = 'smb' | 'mid' | 'enterprise'
export type Lead = { name: string; company: string; employees: number; industry: string }

const INDUSTRIES = ['fintech', 'healthcare', 'retail', 'logistics', 'media', 'devtools', 'education', 'energy']
const FIRST = ['Ada', 'Grace', 'Linus', 'Margaret', 'Alan', 'Barbara', 'Ken', 'Radia', 'Dennis', 'Frances']
const LAST = ['Lovelace', 'Hopper', 'Torvalds', 'Hamilton', 'Turing', 'Liskov', 'Thompson', 'Perlman', 'Ritchie', 'Allen']

/** Deterministic leads, so two runs of one size are the same workload. */
export function makeLeads(count: number, seed = 42): Lead[] {
  let state = seed
  const next = () => (state = (state * 1_103_515_245 + 12_345) % 2_147_483_648) / 2_147_483_648
  return Array.from({ length: count }, (_, i) => ({
    name: `${FIRST[i % FIRST.length]} ${LAST[Math.floor(next() * LAST.length)]}`,
    company: `${LAST[Math.floor(next() * LAST.length)]} ${['Labs', 'Systems', 'Group', 'Works'][i % 4]} ${i}`,
    employees: Math.max(1, Math.round(10 ** (next() * 4.5))),
    industry: INDUSTRIES[Math.floor(next() * INDUSTRIES.length)]!,
  }))
}

export const expectedSegment = (employees: number): Segment =>
  employees < 100 ? 'smb' : employees < 1000 ? 'mid' : 'enterprise'

export const INSTRUCTIONS =
  'Classify each sales lead by company size: "smb" under 100 employees, "mid" 100 to 999, "enterprise" 1000 or more. ' +
  'Then score its fit from 0 to 100 for a B2B analytics product, and give a reason of at most eight words.'

export const OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    segment: { type: 'string', enum: ['smb', 'mid', 'enterprise'] },
    score: { type: 'integer', minimum: 0, maximum: 100 },
    reason: { type: 'string' },
  },
  required: ['segment', 'score', 'reason'],
  additionalProperties: false,
}

export function percentile(sorted: readonly number[], p: number): number | null {
  if (sorted.length === 0) return null
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))]!
}

/** Postgres `timestamptz::text` (`2026-12-11 17:34:49.440754+00`) as epoch milliseconds. */
export function parsePgTime(text: string): number {
  const iso = text.replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00')
  return Date.parse(iso)
}

export type RunConfig = { rows: number; chunkSize: number; users: number; model: string; mode: 'now' | 'deferred' }

export type RunSummary = {
  id: string
  engine: 'keiki' | 'per-row baseline'
  config: RunConfig
  cold: boolean
  firstRowMs: number | null
  p50Ms: number | null
  p95Ms: number | null
  rowsPerSec: number | null
  done: number
  failed: number
  correct: number
  costUsd: number | null
  finishedAt: string
}

export const costPer1kCorrect = (run: Pick<RunSummary, 'costUsd' | 'correct'>) =>
  run.costUsd === null || run.correct === 0 ? null : (run.costUsd / run.correct) * 1000
