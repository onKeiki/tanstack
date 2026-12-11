import { createKeikiLiveRoute } from '@onkeiki/agents/cloud'
import { createFileRoute } from '@tanstack/react-router'
import { keiki, ownsScope } from '../backend'

/** One run user's rows as they commit. The run's ids are lookup keys; the API key never leaves the server. */
export const Route = createFileRoute('/api/live')({
  server: {
    handlers: {
      GET: ({ request }) => {
        const params = new URL(request.url).searchParams
        const entity = params.get('entity') ?? ''
        const user = params.get('user') ?? ''
        if (!ownsScope(entity, user)) return new Response('Unknown run', { status: 404 })
        const { agentId, apiKey, platformUrl } = keiki()
        return createKeikiLiveRoute({ agentId, entity, platformUrl, authenticate: async () => ({ apiKey, userId: user }) })(request)
      },
    },
  },
})
