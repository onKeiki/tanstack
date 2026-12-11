import { useKeikiLive } from '@onkeiki/tanstack/client'
import { createFileRoute } from '@tanstack/react-router'
import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import { RunMetrics, type RowData } from '../metrics'
import { CHUNK_SIZES, MODELS, SIZES, USER_COUNTS, costPer1kCorrect, type RunConfig, type RunSummary } from '../workload'

export const Route = createFileRoute('/')({ component: Stress })

type StartedRun = { id: string; entity: string; cold: boolean; jobs: { id: string; userId: string; offset: number; total: number }[] }
type JobStatus = { status: string; costUsd: number | null; done: number; failed: number }
type Active = { run: StartedRun; config: RunConfig; startedAt: number; metrics: RunMetrics; finished: boolean }
type Baseline = { id: string; total: number; done: number; failed: number; correct: number; costUsd: number; startedAt: number; firstAt: number | null; finishedAt: number | null; p50Ms: number | null; p95Ms: number | null }

const BASELINE_MAX = 1000
const HISTORY_KEY = 'transform-stress-history'

async function json<T>(response: Response): Promise<T> {
  const body = await response.json()
  if (!response.ok) throw new Error(body.error ?? `HTTP ${response.status}`)
  return body
}

/** Best of five pings: the offset from this browser's clock to the server's, within half the fastest round trip. */
async function measureOffset(): Promise<number> {
  let best = { rtt: Infinity, offset: 0 }
  for (let i = 0; i < 5; i++) {
    const sent = Date.now()
    const { now } = await json<{ now: number }>(await fetch('/api/clock'))
    const received = Date.now()
    if (received - sent < best.rtt) best = { rtt: received - sent, offset: now - (sent + received) / 2 }
  }
  return best.offset
}

const ms = (value: number | null) => value === null ? '–' : value < 1000 ? `${Math.round(value)} ms` : `${(value / 1000).toFixed(2)} s`
const usd = (value: number | null) => value === null ? '–' : `$${value < 0.01 ? value.toFixed(5) : value.toFixed(4)}`
const num = (value: number | null, digits = 0) => value === null ? '–' : value.toLocaleString(undefined, { maximumFractionDigits: digits })

function Stress() {
  const [config, setConfig] = useState<RunConfig>({ rows: 200, chunkSize: 10, users: 1, model: MODELS[0], mode: 'now' })
  const [active, setActive] = useState<Active | null>(null)
  const [baseline, setBaseline] = useState<{ state: Baseline; config: RunConfig } | null>(null)
  const [history, setHistory] = useState<RunSummary[]>([])
  const [error, setError] = useState<string | null>(null)
  const [starting, setStarting] = useState(false)
  const offset = useRef(0)

  useEffect(() => {
    setHistory(JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]'))
    void measureOffset().then((value) => { offset.current = value })
  }, [])
  const record = useCallback((summary: RunSummary) => setHistory((current) => {
    const next = [summary, ...current].slice(0, 50)
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next))
    return next
  }), [])
  const finishRun = useCallback((summary: RunSummary) => {
    setActive((current) => current?.run.id === summary.id ? { ...current, finished: true } : current)
    record(summary)
  }, [record])

  const start = async () => {
    setError(null)
    setStarting(true)
    try {
      offset.current = await measureOffset()
      const startedAt = Date.now()
      const run = await json<StartedRun>(await fetch('/api/runs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(config) }))
      setActive({ run, config, startedAt, metrics: new RunMetrics(startedAt, config.rows), finished: false })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Run failed')
    } finally {
      setStarting(false)
    }
  }

  const startBaseline = async () => {
    setError(null)
    try {
      const state = await json<Baseline>(await fetch('/api/baseline', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rows: config.rows, model: config.model }) }))
      setBaseline({ state, config })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Baseline failed')
    }
  }

  const running = active !== null && !active.finished
  const baselineRunning = baseline !== null && baseline.state.finishedAt === null
  const set = <K extends keyof RunConfig>(key: K) => (value: RunConfig[K]) => setConfig((current) => ({ ...current, [key]: value }))

  return <main>
    <header>
      <p className="eyebrow">Keiki transforms</p>
      <h1>Stress test</h1>
      <p className="lede">Classify synthetic sales leads with a model, chunked into durable jobs. Every row streams to this page as its chunk commits.</p>
    </header>

    <section className="controls" aria-label="Run settings">
      <Choice label="Rows" options={SIZES} value={config.rows} onChange={set('rows')} format={(n) => n.toLocaleString()} />
      <Choice label="Rows per model call" options={CHUNK_SIZES} value={config.chunkSize} onChange={set('chunkSize')} />
      <Choice label="Users" options={USER_COUNTS} value={config.users} onChange={set('users')} hint="Rows split across user scopes; 1 means every chunk writes the same user's rows." />
      <Choice label="Model" options={MODELS} value={config.model} onChange={set('model')} />
      <Choice label="Mode" options={['now', 'deferred'] as const} value={config.mode} onChange={set('mode')} format={(mode) => mode === 'now' ? 'Now' : 'Deferred (OpenAI Batch)'} />
      <div className="actions">
        <button type="button" className="primary" onClick={start} disabled={starting || running}>{starting ? 'Starting…' : running ? 'Running…' : `Run ${config.rows.toLocaleString()} rows`}</button>
        {running && <button type="button" onClick={() => fetch(`/api/runs?id=${active.run.id}`, { method: 'DELETE' })}>Cancel</button>}
        <button type="button" onClick={startBaseline} disabled={baselineRunning || config.rows > BASELINE_MAX} title={config.rows > BASELINE_MAX ? `The baseline runs up to ${BASELINE_MAX.toLocaleString()} rows` : undefined}>
          Run per-row baseline
        </button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </section>

    {active && <RunView key={active.run.id} active={active} offset={offset} onFinish={finishRun} />}
    {baseline && <BaselineView key={baseline.state.id} initial={baseline.state} config={baseline.config} onFinish={(state) => {
      setBaseline({ state, config: baseline.config })
      record(baselineSummary(state, baseline.config))
    }} />}
    <History runs={history} onClear={() => { localStorage.removeItem(HISTORY_KEY); setHistory([]) }} />
  </main>
}

function Choice<T extends string | number>(props: { label: string; options: readonly T[]; value: T; onChange: (value: T) => void; format?: (value: T) => string; hint?: string }) {
  return <fieldset>
    <legend>{props.label}</legend>
    <div className="segmented">
      {props.options.map((option) => <button type="button" key={option} aria-pressed={option === props.value} onClick={() => props.onChange(option)}>
        {props.format ? props.format(option) : String(option)}
      </button>)}
    </div>
    {props.hint && <small>{props.hint}</small>}
  </fieldset>
}

function RunView({ active, offset, onFinish }: { active: Active; offset: { current: number }; onFinish: (summary: RunSummary) => void }) {
  const [, rerender] = useReducer((n: number) => n + 1, 0)
  const [jobs, setJobs] = useState<JobStatus[]>([])
  const finished = useRef(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const { run, config, metrics } = active
  const summary = metrics.summary()
  const costUsd = jobs.length && jobs.every((job) => job.costUsd !== null) ? jobs.reduce((sum, job) => sum + (job.costUsd ?? 0), 0) : null
  const status = jobs.length === 0 ? 'queued' : jobs.every((job) => job.status === 'done' || job.status === 'cancelled') ? (jobs.some((job) => job.status === 'cancelled') ? 'cancelled' : 'done') : 'running'

  useEffect(() => {
    let stop = false
    const poll = async () => {
      while (!stop) {
        const next = await fetch(`/api/runs?id=${run.id}`).then((r) => json<JobStatus[]>(r)).catch(() => null)
        if (next) setJobs(next)
        if (next?.every((job) => job.status === 'done' || job.status === 'cancelled')) break
        await new Promise((resolve) => setTimeout(resolve, 1000))
      }
    }
    void poll()
    return () => { stop = true }
  }, [run.id])

  useEffect(() => {
    if (finished.current || (status !== 'done' && status !== 'cancelled')) return
    if (status === 'done' && summary.done + summary.failed < config.rows) return
    finished.current = true
    onFinish({ id: run.id, engine: 'keiki', config, cold: run.cold, ...summary, costUsd, finishedAt: new Date().toISOString() })
  })

  useLayoutEffect(() => {
    const element = canvas.current
    const context = element?.getContext('2d')
    if (!element || !context) return
    const width = element.clientWidth
    const cols = Math.ceil(Math.sqrt(config.rows * 4))
    const size = width / cols
    const height = Math.ceil(config.rows / cols) * size
    const ratio = window.devicePixelRatio || 1
    if (element.width !== Math.round(width * ratio)) { element.width = Math.round(width * ratio); element.height = Math.round(height * ratio); element.style.height = `${height}px` }
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
    context.fillStyle = '#1b1e26'
    context.fillRect(0, 0, width, height)
    for (const row of metrics.rows.values()) {
      context.fillStyle = row.status === 'done' ? (row.correct ? '#4d8dff' : '#b48cff') : row.status === 'failed' ? '#ff5d6c' : row.status === 'cancelled' ? '#3a3f4b' : '#2a2f3a'
      context.fillRect((row.position % cols) * size, Math.floor(row.position / cols) * size, Math.max(1, size - 1), Math.max(1, size - 1))
    }
  })

  const observe = useCallback((userId: string, offsetIndex: number, rows: readonly { id: string; updatedAt: string; data: RowData }[]) => {
    const now = Date.now()
    for (const row of rows) metrics.observe(`${userId}/${row.id}`, offsetIndex + row.data.index, row.data, row.updatedAt, now, offset.current)
    rerender()
  }, [metrics, offset])

  const per1k = costPer1kCorrect({ costUsd, correct: summary.correct })
  return <section className="run" aria-label="Current run">
    {run.jobs.map((job) => <UserStream key={job.id} entity={run.entity} userId={job.userId} offset={job.offset} onRows={observe} />)}
    <div className="run-head">
      <h2>Run {run.id}</h2>
      <span className="pill" data-status={status}>{status}</span>
      <span className="muted">{config.rows.toLocaleString()} rows · {config.chunkSize} per call · {config.users} {config.users === 1 ? 'user' : 'users'} · {config.model} · {config.mode} · {run.cold ? 'cold' : 'warm'}</span>
    </div>
    <dl className="metrics">
      <Metric label="Rows settled" value={`${num(summary.done + summary.failed)} / ${config.rows.toLocaleString()}`} />
      <Metric label="First row visible" value={ms(summary.firstRowMs)} />
      <Metric label="Commit to visible p50" value={ms(summary.p50Ms)} />
      <Metric label="Commit to visible p95" value={ms(summary.p95Ms)} />
      <Metric label="Rows per second" value={num(summary.rowsPerSec, 1)} />
      <Metric label="Failed" value={num(summary.failed)} tone={summary.failed ? 'bad' : undefined} />
      <Metric label="Correct segment" value={summary.done ? `${Math.round((summary.correct / summary.done) * 100)}%` : '–'} />
      <Metric label="Cost per 1,000 correct" value={usd(per1k)} />
    </dl>
    <canvas ref={canvas} className="grid" role="img" aria-label={`${summary.done} of ${config.rows} rows done`} />
    <p className="legend"><i data-k="pending" />Pending <i data-k="done" />Correct <i data-k="wrong" />Wrong segment <i data-k="failed" />Failed</p>
  </section>
}

function UserStream(props: { entity: string; userId: string; offset: number; onRows: (userId: string, offset: number, rows: readonly { id: string; updatedAt: string; data: RowData }[]) => void }) {
  // The run's rows are written only by its transform jobs, which store `RowData`.
  const live = useKeikiLive<RowData>(`/api/live?entity=${props.entity}&user=${props.userId}`)
  const { onRows, userId, offset } = props
  useLayoutEffect(() => { onRows(userId, offset, live.rows) }, [live.rows, onRows, userId, offset])
  return null
}

function BaselineView({ initial, config, onFinish }: { initial: Baseline; config: RunConfig; onFinish: (state: Baseline) => void }) {
  const [state, setState] = useState(initial)
  useEffect(() => {
    let stop = false
    const poll = async () => {
      while (!stop) {
        await new Promise((resolve) => setTimeout(resolve, 1000))
        const next = await fetch(`/api/baseline?id=${initial.id}`).then((r) => json<Baseline>(r)).catch(() => null)
        if (!next || stop) continue
        setState(next)
        if (next.finishedAt !== null) { onFinish(next); break }
      }
    }
    void poll()
    return () => { stop = true }
  }, [initial.id])
  const summary = baselineSummary(state, config)
  return <section className="run" aria-label="Per-row baseline">
    <div className="run-head">
      <h2>Per-row baseline</h2>
      <span className="pill" data-status={state.finishedAt ? 'done' : 'running'}>{state.finishedAt ? 'done' : 'running'}</span>
      <span className="muted">One structured completion per row, 50 in flight, same model and prompt, straight to OpenRouter · {config.model}</span>
    </div>
    <dl className="metrics">
      <Metric label="Rows settled" value={`${num(state.done + state.failed)} / ${state.total.toLocaleString()}`} />
      <Metric label="First row" value={ms(summary.firstRowMs)} />
      <Metric label="Per-call latency p50" value={ms(state.p50Ms)} />
      <Metric label="Per-call latency p95" value={ms(state.p95Ms)} />
      <Metric label="Rows per second" value={num(summary.rowsPerSec, 1)} />
      <Metric label="Failed" value={num(state.failed)} tone={state.failed ? 'bad' : undefined} />
      <Metric label="Correct segment" value={state.done ? `${Math.round((state.correct / state.done) * 100)}%` : '–'} />
      <Metric label="Cost per 1,000 correct" value={usd(costPer1kCorrect(summary))} />
    </dl>
  </section>
}

function baselineSummary(state: Baseline, config: RunConfig): RunSummary {
  const end = state.finishedAt ?? Date.now()
  return {
    id: state.id, engine: 'per-row baseline', config: { ...config, chunkSize: 1, users: 1, mode: 'now' }, cold: false,
    firstRowMs: state.firstAt === null ? null : state.firstAt - state.startedAt,
    p50Ms: state.p50Ms, p95Ms: state.p95Ms,
    rowsPerSec: state.done + state.failed ? (state.done + state.failed) / ((end - state.startedAt) / 1000) : null,
    done: state.done, failed: state.failed, correct: state.correct, costUsd: state.costUsd, finishedAt: new Date(end).toISOString(),
  }
}

function Metric({ label, value, tone }: { label: string; value: string; tone?: 'bad' }) {
  return <div className="metric" data-tone={tone}><dt>{label}</dt><dd>{value}</dd></div>
}

function History({ runs, onClear }: { runs: RunSummary[]; onClear: () => void }) {
  if (!runs.length) return null
  return <section className="history" aria-label="Run history">
    <div className="run-head"><h2>History</h2><button type="button" className="quiet" onClick={onClear}>Clear</button></div>
    <div className="table-wrap">
      <table>
        <thead><tr><th>Engine</th><th>Rows</th><th>Per call</th><th>Users</th><th>Model</th><th>Mode</th><th>Start</th><th>First row</th><th>p50</th><th>p95</th><th>Rows/s</th><th>Failed</th><th>Correct</th><th>$ / 1k correct</th></tr></thead>
        <tbody>{runs.map((run) => <tr key={run.id}>
          <td>{run.engine}</td><td>{run.config.rows.toLocaleString()}</td><td>{run.config.chunkSize}</td><td>{run.config.users}</td><td>{run.config.model.split('/')[1]}</td><td>{run.config.mode}</td>
          <td>{run.cold ? 'cold' : 'warm'}</td><td>{ms(run.firstRowMs)}</td><td>{ms(run.p50Ms)}</td><td>{ms(run.p95Ms)}</td><td>{num(run.rowsPerSec, 1)}</td>
          <td>{run.failed}</td><td>{run.done ? `${Math.round((run.correct / run.done) * 100)}%` : '–'}</td><td>{usd(costPer1kCorrect(run))}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <p className="muted">Keiki p50/p95 is commit to visible in this browser; the baseline's is each call's latency. Cost is what the provider reported.</p>
  </section>
}
