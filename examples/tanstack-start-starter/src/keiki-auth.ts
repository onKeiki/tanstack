import { keikiStart } from '@onkeiki/tanstack'

export const keikiAuth = keikiStart({
  authenticate: async (request) => {
    const apiKey = process.env.KEIKI_API_KEY
    const host = new URL(request.url).hostname
    if (process.env.NODE_ENV !== 'development' || host !== '127.0.0.1' || !apiKey) return null
    return { apiKey, userId: 'local-starter', tools: ['api.tasks.greet'] }
  },
})
