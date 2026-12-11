import { expect, spyOn, test } from 'bun:test'
import { requestHandler } from '@tanstack/react-start/server'
import { KeikiStartError, keikiStart } from '@onkeiki/tanstack'
import { keikiQueryOptions } from '@onkeiki/tanstack/client'

test('authorizes each request independently and sends only its verified identity upstream', async () => {
  const entered = Promise.withResolvers<void>()
  const middleware = keikiStart({
    platformUrl: 'https://keiki.test',
    authenticate: async (request) => {
      const userId = request.headers.get('x-fixture-user')
      if (!userId) return null
      if (userId === 'first') await entered.promise
      else entered.resolve()
      return { userId, apiKey: `test-${userId}`, tools: ['api.tasks.read'] }
    },
  })
  const upstream = spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
    const body = JSON.parse(String(init?.body))
    if (body.userId === 'busy') return new Response(null, { status: 409 })
    return Response.json({ result: { ...body, auth: new Headers(init?.headers).get('Authorization') } })
  })
  const handle = requestHandler(async (request) => {
    const server = middleware.options.server!
    return server({
      context: {},
      data: undefined,
      method: 'POST',
      serverFnMeta: { id: 'fixture', name: 'read', filename: 'fixture.ts' },
      signal: request.signal,
      next: async (options) => {
        // SAFETY: This callback captures the server context supplied by this middleware's next() call.
        const context = options?.context as typeof middleware['~types']['serverContext']
        const result = await context.invokeKeikiTool(
          'agent', new URL(request.url).pathname.slice(1), 'tasks_read', { userId: 'spoofed' },
        )
        throw Response.json(result)
      },
    }).then(
      () => new Response(null, { status: 500 }),
      (failure: Error) => {
        if (failure instanceof Response) return failure
        if (failure instanceof KeikiStartError) {
          return Response.json({ status: failure.status, message: failure.message })
        }
        throw failure
      },
    )
  })
  const request = (path: string, user?: string) => handle(new Request(`https://app.test/${path}`, {
    headers: user ? { 'x-fixture-user': user } : {},
  }), {})
  try {
    const responses = await Promise.all([request('api.tasks.read', 'first'), request('api.tasks.read', 'second')])
    expect(await Promise.all(responses.map((response) => response.json()))).toEqual(['first', 'second'].map((userId) => ({
      userId, auth: `Bearer test-${userId}`, input: { userId: 'spoofed' },
    })))
    expect(await (await request('api.tasks.write', 'second')).json()).toEqual({ status: 403, message: 'Forbidden (HTTP 403)' })
    expect(await (await request('api.tasks.read')).json()).toEqual({ status: 401, message: 'Unauthorized (HTTP 401)' })
    expect(await (await request('api.tasks.read', 'busy')).json()).toEqual({ status: 409, message: 'Keiki tool invocation failed (HTTP 409)' })
    expect(upstream).toHaveBeenCalledTimes(3)
  } finally {
    upstream.mockRestore()
  }
})

test('query keys separate sessions for the same tool and inputs and default staleTime', () => {
  const fn = async ({ data }: { data: string }) => data.length
  const key = { agent: 'agent-1', tool: 'api.tasks.read' }
  const first = keikiQueryOptions(fn, { ...key, session: 'a' }, '')
  const second = keikiQueryOptions(fn, { ...key, session: 'b' }, '', { staleTime: 0 })
  expect(first.queryKey).not.toEqual(second.queryKey)
  expect(first.staleTime).toBe(30_000)
  expect(second.staleTime).toBe(0)
})

test('cancels failed upstream bodies and retries 409 when busyRetry is configured', async () => {
  let cancelled = 0
  let attempts = 0
  const middleware = keikiStart({
    platformUrl: 'https://keiki.test',
    busyRetry: { maxRetries: 2, initialDelayMs: 0 },
    authenticate: async () => ({ userId: 'u1', apiKey: 'test-key', tools: ['api.tasks.read'] }),
  })
  const upstream = spyOn(globalThis, 'fetch').mockImplementation(async () => {
    attempts++
    if (attempts === 1) {
      const body = new ReadableStream({
        start(controller) { controller.enqueue(new TextEncoder().encode('busy')) },
        cancel() { cancelled++ },
      })
      return new Response(body, { status: 409 })
    }
    return Response.json({ result: { ok: true } })
  })
  const handle = requestHandler(async (request) => {
    const server = middleware.options.server!
    return server({
      context: {},
      data: undefined,
      method: 'POST',
      serverFnMeta: { id: 'fixture', name: 'read', filename: 'fixture.ts' },
      signal: request.signal,
      next: async (options) => {
        // SAFETY: This callback captures the server context supplied by this middleware's next() call.
        const context = options?.context as typeof middleware['~types']['serverContext']
        throw Response.json(await context.invokeKeikiTool('agent', 'api.tasks.read', 'tasks_read', {}))
      },
    }).then(
      () => new Response(null, { status: 500 }),
      (failure: Error) => {
        if (failure instanceof Response) return failure
        throw failure
      },
    )
  })
  try {
    const response = await handle(new Request('https://app.test/api.tasks.read'), {})
    expect(await response.json()).toEqual({ ok: true })
    expect(attempts).toBe(2)
    expect(cancelled).toBe(1)
  } finally {
    upstream.mockRestore()
  }
})
