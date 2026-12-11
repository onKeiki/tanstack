import { createMiddleware, createServerOnlyFn } from '@tanstack/react-start'
import { keikiStart } from '@onkeiki/tanstack'

export const demoUserSession = createServerOnlyFn(async () => {
  const { useSession } = await import('@tanstack/react-start/server')
  const password = process.env.TODO_SESSION_SECRET
  if (!password || password.length < 32) throw new Error('Set TODO_SESSION_SECRET to at least 32 characters')
  return useSession<{ userId?: string }>({
    name: 'todo-session',
    password,
    cookie: { httpOnly: true, sameSite: 'strict', secure: false },
  })
})

export const demoSession = createMiddleware().server(async ({ next, request }) => {
  if (request.method === 'GET') {
    const session = await demoUserSession()
    if (!session.data.userId) await session.update({ userId: crypto.randomUUID() })
  }
  return next()
})

export const keikiAuth = keikiStart({
  authenticate: async (request) => {
    const apiKey = process.env.KEIKI_API_KEY
    const userId = (await demoUserSession()).data.userId
    const item = request.headers.get('x-todo-item')
    return apiKey && userId && item && /^[1-9]\d{0,5}$/.test(item)
      ? { apiKey, userId: `${userId}:todo:${item}`, tools: ['api.tasks.solve'] }
      : null
  },
})
