import { createFileRoute } from '@tanstack/react-router'

/** The server's clock, which is the database's: both run on one host. Browsers use it to time commit-to-visible. */
export const Route = createFileRoute('/api/clock')({
  server: { handlers: { GET: () => Response.json({ now: Date.now() }, { headers: { 'Cache-Control': 'no-store' } }) } },
})
