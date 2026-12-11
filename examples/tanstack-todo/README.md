# Math Todo · TanStack Start

Three seeded equations start queued. **Solve todos** sends all three to the
synced agent concurrently. Its tool runs each equation in the platform sandbox;
the app shows each result or error as it arrives. Each item uses its own identity
within the anonymous demo session so the platform can serialize same-item retries
without making unrelated items wait for one another.

Install Bun and a `keiki` CLI that supports `sync --codegen --tanstack-start`.
Run the following from the repository root:

```sh
cd examples/tanstack-todo
bun install
export KEIKI_PLATFORM_URL=http://127.0.0.1:8080
export TODO_SESSION_SECRET="$(openssl rand -hex 32)"
# Export KEIKI_API_KEY for your local platform organization before syncing.
bun run sync
bun run dev
```

Open http://127.0.0.1:5199. Sync generates the typed TanStack Start wrappers from
the platform's published manifest. The API key stays on the server. The app
binds to localhost and uses a sealed anonymous cookie; use your own authenticated
session and HTTPS if adapting it for a public deployment. Todo state lives in
the page and resets on reload.

`bun run build` syncs and regenerates the wrappers before compiling. To sync on
save during development, run `keiki dev --port 5199 --tanstack-start src/keiki-auth.ts`
in a second terminal from the app root. Use a development agent and don't
expose the demo to untrusted clients.

For the **Bank statement** example at `/statement`, enable the synced agent's
API gateway in the Keiki dashboard. The agent chooses the summary and chart
categories through a typed tool call. The app renders the original fictional
transactions and computes the selected category totals from those rows.

For **Agent chat** at `/chat`, use the same API gateway. Ask for the current
time to see a tool call and its result before the streamed final answer.
The two assistant-ui conversations run independently.

The statement uses `renderKeikiTool` to decode the view and finish the tool turn.
Chat uses `createKeikiChatRoute` to keep the key on the server and
`createKeikiChatAdapter` to stream replies and run the demo time tool in the
browser. Use the gateway's default managed mode for chat.

With the demo running, install Chromium from this example directory with
`bunx playwright install chromium`, then run
`bun run stress 3`. Each batch starts three sandbox
todos and two independent chat conversations. The script reports elapsed time,
throughput, todo status transitions, and any failed batches or conversations.
Set `DEMO_URL` for a different local address or `CHROMIUM_EXECUTABLE` to use an
existing Chromium binary.
