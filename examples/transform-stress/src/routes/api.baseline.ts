import { createFileRoute } from '@tanstack/react-router'
import { type } from 'arktype'
import { BaselineBody, baseline, guardBenchmarkRequest, startBaseline } from '../backend'

export const Route = createFileRoute('/api/baseline')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const rejected = guardBenchmarkRequest(request)
        if (rejected) return rejected
        const body = BaselineBody(await request.json().catch(() => null))
        if (body instanceof type.errors) return Response.json({ error: body.summary }, { status: 400 })
        if (body.rows > 1000) return Response.json({ error: 'The baseline runs up to 1,000 rows' }, { status: 400 })
        const { latencies: _, ...state } = startBaseline(body)
        return Response.json({ ...state, p50Ms: null, p95Ms: null })
      },
      GET: ({ request }) => {
        const state = baseline(new URL(request.url).searchParams.get('id') ?? '')
        if (!state) return Response.json({ error: 'Unknown baseline' }, { status: 404 })
        const sorted = [...state.latencies].sort((a, b) => a - b)
        const { latencies: _, ...rest } = state
        return Response.json({ ...rest, p50Ms: sorted[Math.floor(sorted.length / 2)] ?? null, p95Ms: sorted[Math.floor(sorted.length * 0.95)] ?? null })
      },
    },
  },
})
