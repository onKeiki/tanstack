import { createCsrfMiddleware, createStart } from '@tanstack/react-start'
import { demoSession } from './keiki-auth'

const csrf = createCsrfMiddleware({ filter: ({ handlerType }) => handlerType === 'serverFn' })

export const startInstance = createStart(() => ({ requestMiddleware: [csrf, demoSession] }))
