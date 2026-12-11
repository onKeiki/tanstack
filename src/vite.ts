import { syncKeikiBuild, type KeikiBuildOptions } from '@onkeiki/agents/build-sync'

export function keikiStartVite(options: KeikiBuildOptions & { readonly auth: string }) {
  return {
    name: 'keiki-tanstack-start',
    apply: 'build' as const,
    buildApp: {
      order: 'pre' as const,
      async handler({ config }: { config: { root: string } }) {
        await syncKeikiBuild(config.root, options, options.auth)
      },
    },
  }
}
