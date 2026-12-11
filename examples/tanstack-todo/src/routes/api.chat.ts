import { createKeikiChatRoute } from '@onkeiki/agents/cloud'
import { createFileRoute } from '@tanstack/react-router'
import { agentId } from '../../keiki/_generated/agent'
import { CHAT_MESSAGE_LIMIT } from '../chat'
import { demoUserSession } from '../keiki-auth'

const post = createKeikiChatRoute({
  agentId, platformUrl: process.env.KEIKI_PLATFORM_URL, limits: { maxMessageLength: CHAT_MESSAGE_LIMIT },
  authenticate: async () => {
    const apiKey = process.env.KEIKI_API_KEY
    const ownerId = (await demoUserSession()).data.userId
    return apiKey && ownerId ? { apiKey, ownerId } : null
  },
  tools: [{ type: 'function', function: {
    name: 'get_demo_time', description: 'Get the current time in UTC. Use when asked for the time.',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
  } }],
})

export const Route = createFileRoute('/api/chat')({
  server: { handlers: { POST: ({ request }) => post(request) } },
})
