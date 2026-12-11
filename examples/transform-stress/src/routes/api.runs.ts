import { createFileRoute } from '@tanstack/react-router'
import { type } from 'arktype'
import { RunBody, cancelRun, failure, guardBenchmarkRequest, runJobs, startRun } from '../backend'

export const Route = createFileRoute('/api/runs')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const rejected = guardBenchmarkRequest(request)
        if (rejected) return rejected
        const config = RunBody(await request.json().catch(() => null))
        if (config instanceof type.errors) return Response.json({ error: config.summary }, { status: 400 })
        return startRun(config).then((run) => Response.json(run), failure)
      },
      GET: async ({ request }) => {
        const jobs = await runJobs(new URL(request.url).searchParams.get('id') ?? '').catch(failure)
        return jobs instanceof Response ? jobs : jobs ? Response.json(jobs) : Response.json({ error: 'Unknown run' }, { status: 404 })
      },
      DELETE: async ({ request }) => {
        const rejected = guardBenchmarkRequest(request)
        if (rejected) return rejected
        const ok = await cancelRun(new URL(request.url).searchParams.get('id') ?? '').catch(failure)
        return ok instanceof Response ? ok : Response.json({ ok }, { status: ok ? 200 : 404 })
      },
    },
  },
})
