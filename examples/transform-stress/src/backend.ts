/** Server-only: the Keiki key, the run registry, and the per-row baseline. Never imported by the browser. */
import { createCloudClient, type TransformJob } from '@onkeiki/agents/cloud'
import { type } from 'arktype'
import { CHUNK_SIZES, INSTRUCTIONS, MODELS, OUTPUT_SCHEMA, SIZES, USER_COUNTS, expectedSegment, makeLeads, type Lead, type RunConfig } from './workload'

const env = (name: string) => {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is not set`)
  return value
}

export const keiki = () => ({
  agentId: env('KEIKI_AGENT_ID'),
  apiKey: env('KEIKI_API_KEY'),
  platformUrl: env('KEIKI_PLATFORM_URL'),
})

const cloud = () => createCloudClient({ apiKey: keiki().apiKey, baseUrl: keiki().platformUrl })

/** Request bodies: every setting must be one of the page's choices. */
export const RunBody = type({
  rows: type.enumerated(...SIZES),
  chunkSize: type.enumerated(...CHUNK_SIZES),
  users: type.enumerated(...USER_COUNTS),
  model: type.enumerated(...MODELS),
  mode: "'now' | 'deferred'",
})
export const BaselineBody = RunBody.pick('rows', 'model')

export const failure = (error: Error) => Response.json({ error: error.message }, { status: 502 })

export function guardBenchmarkRequest(request: Request): Response | undefined {
  const origin = request.headers.get('origin')
  if (origin !== null && origin !== new URL(request.url).origin) {
    return Response.json({ error: 'Origin does not match the benchmark server' }, { status: 403 })
  }
  const mediaType = request.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase()
  if (request.method === 'POST' && mediaType !== 'application/json') {
    return Response.json({ error: 'Expected an application/json request' }, { status: 415 })
  }
}

export type StartedRun = {
  id: string
  entity: string
  cold: boolean
  serverNow: number
  jobs: { id: string; userId: string; offset: number; total: number }[]
}

const runs = new Map<string, string[]>()
const scopes = new Set<string>()

/** Live feeds open only for an entity and user this server started a job under. */
export const ownsScope = (entity: string, userId: string) => scopes.has(`${entity}\n${userId}`)
let warm = false

const RUN_ID = /^[a-f0-9]{8}$/

/** One run: the leads split across `users` identities, one transform job each. */
export async function startRun(config: RunConfig): Promise<StartedRun> {
  const id = crypto.randomUUID().slice(0, 8)
  const entity = `run_${id}`
  const leads = makeLeads(config.rows)
  const parts = Array.from({ length: config.users }, (_, user) => leads.filter((_, i) => i % config.users === user))
  const cold = !warm
  warm = true
  let offset = 0
  const submissions = await Promise.allSettled(parts.map(async (rows, user) => {
    const userId = `stress-${id}-${user}`
    const start = offset
    offset += rows.length
    const job = await cloud().transforms.create({
      agentId: keiki().agentId, entity, userId, rows, chunkSize: config.chunkSize, mode: config.mode,
      model: { id: config.model, instructions: INSTRUCTIONS, output: OUTPUT_SCHEMA },
    })
    return { id: job.id, userId, offset: start, total: rows.length }
  }))
  const jobs = submissions.flatMap((submission) => submission.status === 'fulfilled' ? [submission.value] : [])
  const rejected = submissions.find((submission) => submission.status === 'rejected')
  if (jobs.length) runs.set(id, jobs.map((job) => job.id))
  if (rejected) {
    if (jobs.length) {
      try {
        await cancelRun(id)
        runs.delete(id)
      } catch (cause) {
        throw new Error(`Run ${id} started only partially and could not be fully cancelled. Retry with DELETE /api/runs?id=${id}.`, { cause })
      }
    }
    throw rejected.reason
  }
  for (const job of jobs) scopes.add(`${entity}\n${job.userId}`)
  return { id, entity, cold, serverNow: Date.now(), jobs }
}

export async function runJobs(runId: string): Promise<TransformJob[] | null> {
  const ids = RUN_ID.test(runId) ? runs.get(runId) : undefined
  return ids ? Promise.all(ids.map((id) => cloud().transforms.get(keiki().agentId, id))) : null
}

export async function cancelRun(runId: string): Promise<boolean> {
  const ids = RUN_ID.test(runId) ? runs.get(runId) : undefined
  if (!ids) return false
  await Promise.all(ids.map((id) => cloud().transforms.cancel(keiki().agentId, id)))
  return true
}

/**
 * The common alternative: one structured completion per row with a fixed number
 * in flight (what a `generateObject` loop does), on the same model and prompt.
 */
export type BaselineState = {
  id: string
  total: number
  done: number
  failed: number
  correct: number
  costUsd: number
  startedAt: number
  firstAt: number | null
  finishedAt: number | null
  latencies: number[]
}

const baselines = new Map<string, BaselineState>()
const BASELINE_CONCURRENCY = 50

type Completion = { choices?: { message?: { content?: string } }[]; usage?: { cost?: number } }

async function classify(model: string, lead: Lead): Promise<{ segment?: string; costUsd: number }> {
  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env('OPENROUTER_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      usage: { include: true },
      messages: [{ role: 'system', content: INSTRUCTIONS }, { role: 'user', content: JSON.stringify(lead) }],
      response_format: { type: 'json_schema', json_schema: { name: 'lead', strict: true, schema: OUTPUT_SCHEMA } },
    }),
  })
  if (!response.ok) throw new Error(`OpenRouter ${response.status}`)
  const body: Completion = await response.json()
  const content = body.choices?.[0]?.message?.content ?? '{}'
  const parsed: { segment?: string } = JSON.parse(content)
  return { segment: parsed.segment, costUsd: body.usage?.cost ?? 0 }
}

export function startBaseline(config: Pick<RunConfig, 'rows' | 'model'>): BaselineState {
  const leads = makeLeads(config.rows)
  const state: BaselineState = {
    id: crypto.randomUUID().slice(0, 8), total: leads.length, done: 0, failed: 0, correct: 0, costUsd: 0,
    startedAt: Date.now(), firstAt: null, finishedAt: null, latencies: [],
  }
  baselines.set(state.id, state)
  let next = 0
  const worker = async () => {
    while (next < leads.length) {
      const lead = leads[next++]!
      const began = Date.now()
      try {
        const { segment, costUsd } = await classify(config.model, lead)
        state.done++
        state.costUsd += costUsd
        if (segment === expectedSegment(lead.employees)) state.correct++
      } catch {
        state.failed++
      }
      state.firstAt ??= Date.now()
      state.latencies.push(Date.now() - began)
    }
  }
  void Promise.all(Array.from({ length: BASELINE_CONCURRENCY }, worker)).then(() => { state.finishedAt = Date.now() })
  return state
}

export const baseline = (id: string) => baselines.get(id) ?? null
