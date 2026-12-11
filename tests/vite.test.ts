import { expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { keikiStartVite } from '@onkeiki/tanstack/vite'

test('Vite opts in only for builds and runs sync before compilation', async () => {
  const root = await mkdtemp(join(import.meta.dir, '.build-sync-'))
  const plugin = keikiStartVite({ auth: 'src/keiki-auth.ts' })
  const apiKey = process.env.KEIKI_API_KEY
  try {
    expect(plugin.apply).toBe('build')
    expect(plugin.buildApp.order).toBe('pre')
    process.env.KEIKI_API_KEY = ''
    await expect(plugin.buildApp.handler({ config: { root } })).rejects.toThrow('Keiki build sync failed')
  } finally {
    if (apiKey === undefined) delete process.env.KEIKI_API_KEY
    else process.env.KEIKI_API_KEY = apiKey
    await rm(root, { force: true, recursive: true })
  }
})
