import { mutationOptions, queryOptions } from '@tanstack/react-query'
import { useMemo, useSyncExternalStore } from 'react'
import { createKeikiLiveStore } from '@onkeiki/agents/live'
import type { KeikiLiveJson, KeikiLiveSnapshot, KeikiLiveStoreOptions } from '@onkeiki/agents/live'

export { createKeikiLiveStore } from '@onkeiki/agents/live'
export type { KeikiLiveJson, KeikiLiveRow, KeikiLiveSnapshot, KeikiLiveStatus, KeikiLiveStoreOptions } from '@onkeiki/agents/live'

export type ToolServerFn<Input, Output> = (options: { data: Input; signal?: AbortSignal }) => Promise<Output>

export type KeikiQueryOptions = {
  readonly staleTime?: number
}

const DEFAULT_STALE_TIME_MS = 30_000

export function keikiMutationOptions<Input, Output>(fn: ToolServerFn<Input, Output>) {
  return mutationOptions({ mutationFn: (data: Input) => fn({ data }) })
}

export function keikiQueryOptions<Input, Output>(
  fn: ToolServerFn<Input, Output>,
  key: { readonly session: string; readonly agent: string; readonly tool: string },
  data: Input,
  options?: KeikiQueryOptions,
) {
  return queryOptions({
    queryKey: ['keiki', key.session, key.agent, key.tool, data] as const,
    queryFn: ({ signal }) => fn({ data, signal }),
    staleTime: options?.staleTime ?? DEFAULT_STALE_TIME_MS,
  })
}

const NOT_CONNECTED: KeikiLiveSnapshot<never> = { rows: [], status: 'connecting', cursor: null }

/**
 * Rows of one entity, kept live from a `createKeikiLiveRoute` endpoint. The
 * store is keyed by `url`; changing it opens a new feed.
 */
export function useKeikiLive<Data = KeikiLiveJson>(url: string, options?: KeikiLiveStoreOptions<Data>): KeikiLiveSnapshot<Data> {
  // eslint-disable-next-line react-hooks/exhaustive-deps -- one feed per url; options are read once
  const store = useMemo(() => createKeikiLiveStore(url, options), [url])
  return useSyncExternalStore(store.subscribe, store.getSnapshot, () => NOT_CONNECTED)
}
