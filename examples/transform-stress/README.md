# Transform stress · TanStack Start

Runs `cloud.transforms.create` on 50 to 5,000 synthetic sales leads and streams
every row back with `useKeikiLive` as its chunk commits. A model classifies each
lead's segment by company size, so every row has a known right answer.

The page measures, per run:

- **First row visible:** from pressing Run to the first settled row on screen.
- **Commit to visible p50/p95:** from the row's commit (`updated_at`, database
  clock) to the frame that drew it. The browser corrects for its clock offset
  with the best of five pings to `/api/clock`; the app server and database must
  share a host clock.
- **Rows per second, failures, correct segment, cost per 1,000 correct rows**
  (cost as the provider reported it).
- **Cold or warm:** the first run after the server starts is cold.

**Users** splits the rows across user scopes: 1 means every chunk writes the
same user's rows, 4 means four jobs on distinct rows in parallel. **Run per-row
baseline** sends the same rows to OpenRouter as one structured completion per
row, 50 in flight, the way a `generateObject` loop would (up to 1,000 rows).
Its p50/p95 is per-call latency, not commit to visible.

```sh
cd examples/transform-stress
bun install
export KEIKI_PLATFORM_URL=http://127.0.0.1:8080 KEIKI_API_KEY=sk_... KEIKI_AGENT_ID=...
export OPENROUTER_API_KEY=...   # only for the baseline
bun run build && bun run start  # http://localhost:5299
```

`bun run stress 50 200 500 1000 5000` runs the same workloads headless against
the running app and prints the same metrics (`CHUNK`, `USERS`, `MODEL` and
`MODE` set the run; `APP_URL` points it elsewhere).

The app has no sign-in: anyone who can reach it spends the configured key. Keep
it on localhost or behind your own authentication. The server binds `127.0.0.1`
unless `HOST` is set.
