/**
 * Headless runs against the app: `bun stress.ts [rows...]` (default 50 200 500 1000 5000).
 * Each run reads every user's live stream, so p50/p95 is commit to visible here, on the database host's clock.
 * Env: APP_URL (default http://127.0.0.1:5299), CHUNK, USERS, MODEL, MODE.
 */
import { RunMetrics, type RowData } from './src/metrics'
import { costPer1kCorrect, MODELS, SIZES, type RunConfig } from './src/workload'

const origin = process.env.APP_URL ?? 'http://127.0.0.1:5299'
const sizes = process.argv.slice(2).map(Number)
const base = {
  chunkSize: Number(process.env.CHUNK ?? 50),
  users: Number(process.env.USERS ?? 1),
  model: process.env.MODEL ?? MODELS[0],
  mode: process.env.MODE === 'deferred' ? 'deferred' : 'now',
} satisfies Omit<RunConfig, 'rows'>

type Wire = { rows?: { id: string; updated_at: string; data: RowData }[] }

/** Minimal SSE reader: `snapshot` and `change` pages go to `onPage` until `signal` aborts. */
async function stream(url: string, signal: AbortSignal, onPage: (page: Wire) => void) {
  const response = await fetch(url, { signal })
  if (!response.body) throw new Error(`No stream from ${url}`)
  const decoder = new TextDecoder()
  let buffer = ''
  for await (const chunk of response.body) {
    buffer += decoder.decode(chunk, { stream: true })
    let end
    while ((end = buffer.indexOf('\n\n')) !== -1) {
      const block = buffer.slice(0, end)
      buffer = buffer.slice(end + 2)
      const event = /^event: (.+)$/m.exec(block)?.[1]
      const data = block.split('\n').filter((line) => line.startsWith('data: ')).map((line) => line.slice(6)).join('\n')
      if ((event === 'snapshot' || event === 'change') && data) onPage(JSON.parse(data))
    }
  }
}

async function run(rows: number) {
  const config: RunConfig = { rows, ...base }
  const startedAt = Date.now()
  const response = await fetch(`${origin}/api/runs`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(config) })
  const started = await response.json()
  if (!response.ok) throw new Error(started.error)
  const metrics = new RunMetrics(startedAt, rows)
  const abort = new AbortController()
  const streams = started.jobs.map((job: { userId: string; offset: number }) =>
    stream(`${origin}/api/live?entity=${started.entity}&user=${job.userId}`, abort.signal, (page) => {
      const now = Date.now()
      for (const row of page.rows ?? []) metrics.observe(`${job.userId}/${row.id}`, job.offset + row.data.index, row.data, row.updated_at, now, 0)
    }).catch((error) => { if (!abort.signal.aborted) throw error }))
  let costUsd: number | null = null
  for (;;) {
    await Bun.sleep(1000)
    const jobs: { status: string; costUsd: number | null }[] = await fetch(`${origin}/api/runs?id=${started.id}`).then((r) => r.json())
    costUsd = jobs.every((job) => job.costUsd !== null) ? jobs.reduce((sum, job) => sum + (job.costUsd ?? 0), 0) : null
    const summary = metrics.summary()
    if (jobs.every((job) => job.status === 'done' || job.status === 'cancelled') && summary.done + summary.failed >= rows) break
  }
  abort.abort()
  await Promise.allSettled(streams)
  const summary = metrics.summary()
  return { rows, cold: started.cold, ...summary, costUsd, per1k: costPer1kCorrect({ costUsd, correct: summary.correct }) }
}

const results = []
for (const rows of sizes.length ? sizes : SIZES) {
  const result = await run(rows)
  results.push(result)
  console.log(JSON.stringify(result))
}
console.table(results.map((r) => ({
  rows: r.rows, start: r.cold ? 'cold' : 'warm', firstRowMs: r.firstRowMs, p50Ms: r.p50Ms, p95Ms: r.p95Ms,
  rowsPerSec: r.rowsPerSec?.toFixed(1), failed: r.failed, correct: `${Math.round((r.correct / Math.max(1, r.done)) * 100)}%`,
  costUsd: r.costUsd?.toFixed(5), per1kCorrect: r.per1k?.toFixed(5),
})))
