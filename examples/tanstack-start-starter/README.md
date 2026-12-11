# Keiki + TanStack Start starter

Copy this directory to start a small TanStack Start app with a typed server
function. The greeting calls a synced Keiki tool without an assistant-ui dependency.

## Setup

Install Bun and a `keiki` CLI that supports `sync --codegen --tanstack-start`.
The starter requires the Agents SDK 0.2.1 and TanStack adapter 0.1.0.

```sh
# From the repository root
cp -R examples/tanstack-start-starter/. ../my-keiki-app/
cd ../my-keiki-app
bun install
```

Copy `.env.example` to `.env` and set `KEIKI_API_KEY` and
`KEIKI_AGENT_NAME`. Choose a different name for each copy using the same API
key so syncing one app doesn't replace another app's tools. Keep the API key
server-side, never in a `VITE_*` variable. Set `KEIKI_PLATFORM_URL` only if
using a custom platform. Then run:

```sh
bun run sync
bun run dev
```

Open the Vite URL at `127.0.0.1` and click **Run greeting tool**.
`bun run build` syncs the agent and regenerates the wrappers before compiling.
Set the build environment's `KEIKI_API_KEY` and `KEIKI_AGENT_NAME` before deploying.

For sync on save, keep `keiki dev --port 5173 --tanstack-start src/keiki-auth.ts`
running in this directory alongside Vite. Use the port Vite printed if it differs.
This exposes the local port publicly; enable production-grade auth and signed
callbacks before exposing any private routes. Without the tunnel, use
`bun run sync` to refresh the wrappers during development.

The auth callback permits only a fixed local identity in development.
Before deployment, replace it with your own verified session lookup and
server-side tool authorization. Do not expose the development server to
untrusted clients.
