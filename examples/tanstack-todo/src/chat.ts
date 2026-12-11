import { createKeikiChatAdapter } from '@onkeiki/agents/assistant-ui'

export const CHAT_MESSAGE_LIMIT = 8_000
export const chatAdapter = () => createKeikiChatAdapter({
  endpoint: '/api/chat',
  messageLimit: CHAT_MESSAGE_LIMIT,
  tools: { get_demo_time: () => new Date().toISOString() },
  busyRetry: { maxRetries: 5, initialDelayMs: 50 },
})
