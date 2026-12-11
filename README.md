# Keiki for TanStack Start

Call synced Keiki tools from TanStack Start server functions and use their
generated types in React Query.

```sh
npm install @onkeiki/tanstack @onkeiki/agents@^0.2.1 effect@^4.2.1 @tanstack/react-query
```

Export `keikiAuth` from `src/keiki-auth.ts`. Use your app's existing server-side
session lookup to get the verified user ID, Keiki API key, and allowed tool
paths. Return `null` when the caller has no verified session.

```ts
import { keikiStart } from '@onkeiki/tanstack'
import { getVerifiedSession } from './auth.server'

export const keikiAuth = keikiStart({
  authenticate: async (request) => {
    const session = await getVerifiedSession(request)
    return session && {
      userId: session.userId,
      apiKey: session.keikiApiKey,
      tools: ['api.tasks.add'],
    }
  },
})
```

Generate typed server functions with the Keiki CLI.

```sh
keiki codegen --agent <agent-ref> --tanstack-start src/keiki-auth.ts
```

In your routes or components, import `keikiQueryOptions` and
`keikiMutationOptions` from `@onkeiki/tanstack/client` and pass a generated tool
from `keiki/_generated/tanstack-start.ts`. For queries, scope the cache key to
the signed-in session, agent, and tool path. Keep the API key on the server.

For live entity updates, mount `createKeikiLiveRoute` from `@onkeiki/tanstack`
as an authenticated GET handler and connect from the browser with
`useKeikiLive` from `@onkeiki/tanstack/client`.

To sync and generate types during production builds, add
`keikiStartVite({ auth: 'src/keiki-auth.ts' })` from `@onkeiki/tanstack/vite`
to your Vite plugins. The build hook requires Bun, the Keiki CLI, and a
server-side `KEIKI_API_KEY` in the build environment.

## Examples

- [TanStack Start starter](examples/tanstack-start-starter) runs one typed tool.
- [Math Todo](examples/tanstack-todo) includes sandbox tools, a generated bank statement, and streaming chat.
- [Transform stress](examples/transform-stress) measures batch transforms and live updates on synthetic rows.

## Development

After `@onkeiki/agents@0.2.1` is available on npm, run these commands with Bun.

```sh
bun install
bun run build
bun run check-types
bun run lint
bun test
```
