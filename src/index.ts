import { createMiddleware } from '@tanstack/react-start'
import { Schema } from 'effect'
import { invokeSyncedTool, SyncedToolError, type BusyRetry } from '@onkeiki/agents/cloud'

export { createKeikiLiveRoute } from '@onkeiki/agents/cloud'
export { keikiMutationOptions, keikiQueryOptions } from './client.js'
export type { KeikiQueryOptions, ToolServerFn } from './client.js'

const auth = Schema.Struct({
  apiKey: Schema.NonEmptyString,
  userId: Schema.NonEmptyString,
  tools: Schema.Array(Schema.String),
})

export type KeikiStartOptions = {
  readonly authenticate: (request: Request) => Promise<typeof auth.Type | null>
  readonly platformUrl?: string
  readonly busyRetry?: BusyRetry
}

export class KeikiStartError extends Error {
  constructor(readonly status: number, message: string) {
    super(`${message} (HTTP ${status})`)
    this.name = 'KeikiStartError'
  }
}

export function keikiStart(options: KeikiStartOptions) {
  const retry = options.busyRetry
  if (retry && [retry.maxRetries, retry.initialDelayMs, retry.maxDelayMs ?? 1_000]
    .some((value) => !Number.isSafeInteger(value) || value < 0)) {
    throw new RangeError('Invalid tool retry limits')
  }
  return createMiddleware({ type: 'function' }).server(async ({ next, signal }) => {
    const { getRequest } = await import('@tanstack/react-start/server')
    const session = await options.authenticate(getRequest())
    if (!session) throw new KeikiStartError(401, 'Unauthorized')
    const { apiKey, userId, tools } = Schema.decodeUnknownSync(auth)(session)
    const allowedTools = new Set(tools)
    return next({
      context: {
        invokeKeikiTool: async <Input, Output>(agentId: string, path: string, name: string, input: Input): Promise<Output> => {
          if (!allowedTools.has(path)) throw new KeikiStartError(403, 'Forbidden')
          try {
            // SAFETY: The generated wrapper supplies the output type from the same platform tool manifest.
            return await invokeSyncedTool({
              agentId, name, userId, input, apiKey, signal, busyRetry: retry,
              platformUrl: options.platformUrl,
            }) as Output
          } catch (error) {
            if (error instanceof SyncedToolError) {
              throw new KeikiStartError(error.status, 'Keiki tool invocation failed')
            }
            throw error
          }
        },
      },
    })
  })
}
