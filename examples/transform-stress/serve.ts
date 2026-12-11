/** Production server for the built app: static client assets, then the TanStack Start handler. */
import { join } from 'node:path'

const entry = './dist/server/server.js'
const server: { fetch(request: Request): Promise<Response> } = (await import(entry)).default
const client = join(import.meta.dir, 'dist/client')
const port = Number(process.env.PORT ?? 5299)

Bun.serve({
  port,
  hostname: process.env.HOST ?? '127.0.0.1',
  idleTimeout: 0,
  async fetch(request) {
    const { pathname } = new URL(request.url)
    if (pathname !== '/' && !pathname.includes('..')) {
      const file = Bun.file(join(client, pathname))
      if (await file.exists()) return new Response(file, { headers: { 'Cache-Control': pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' } })
    }
    return server.fetch(request)
  },
})
console.log(`transform-stress on http://localhost:${port}`)
