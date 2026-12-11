/** Aggregates live rows into the run's metrics, in the browser and the CLI alike. */
import { expectedSegment, parsePgTime, percentile, type Lead } from './workload'

export type RowData = { index: number; status: 'pending' | 'done' | 'failed' | 'cancelled'; input: Lead; output?: { segment?: string } | null }

export type RowState = { position: number; status: RowData['status']; correct: boolean; visibleMs: number | null }

export class RunMetrics {
  readonly rows = new Map<string, RowState>()
  firstAt: number | null = null
  lastAt: number | null = null

  constructor(readonly startedAt: number, readonly total: number) {}

  /** `now` and `serverOffset` put the moment the row became visible on the database's clock. */
  observe(key: string, position: number, data: RowData, updatedAt: string, now: number, serverOffset: number) {
    const previous = this.rows.get(key)
    if (previous && previous.status !== 'pending') return
    const settled = data.status === 'done' || data.status === 'failed'
    // Rows already settled when first seen arrived in a snapshot, not as a change; they carry no visibility time.
    const visibleMs = settled && previous ? Math.max(0, now + serverOffset - parsePgTime(updatedAt)) : null
    const correct = data.status === 'done' && data.output?.segment === expectedSegment(data.input.employees)
    this.rows.set(key, { position, status: data.status, correct, visibleMs })
    if (settled) {
      this.firstAt ??= now
      this.lastAt = now
    }
  }

  summary() {
    let done = 0, failed = 0, correct = 0
    const visible: number[] = []
    for (const row of this.rows.values()) {
      if (row.status === 'done') done++
      if (row.status === 'failed') failed++
      if (row.correct) correct++
      if (row.visibleMs !== null) visible.push(row.visibleMs)
    }
    visible.sort((a, b) => a - b)
    const elapsed = this.lastAt === null ? null : (this.lastAt - this.startedAt) / 1000
    return {
      done, failed, correct, seen: this.rows.size,
      firstRowMs: this.firstAt === null ? null : this.firstAt - this.startedAt,
      p50Ms: percentile(visible, 50),
      p95Ms: percentile(visible, 95),
      rowsPerSec: elapsed ? (done + failed) / elapsed : null,
    }
  }
}
