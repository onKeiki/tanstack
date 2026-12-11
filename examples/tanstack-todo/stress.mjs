import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const batches = Number(process.argv[2] ?? 3)
assert(Number.isInteger(batches) && batches >= 1 && batches <= 10, 'Specify 1–10 parallel batches')
const origin = process.env.DEMO_URL ?? 'http://127.0.0.1:5199'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE })
const timeout = 60_000

async function measure(kind, work) {
  const start = performance.now()
  try {
    const result = await work()
    return { kind, ms: Math.round(performance.now() - start), ...result }
  } catch (error) {
    return { kind, ms: Math.round(performance.now() - start), error: error.message }
  }
}

try {
  const pages = await Promise.all(Array.from({ length: batches }, async () => {
    const context = await browser.newContext()
    const [todo, chat] = await Promise.all([context.newPage(), context.newPage()])
    await todo.goto(origin, { waitUntil: 'networkidle' })
    await chat.goto(`${origin}/chat`, { waitUntil: 'networkidle' })
    assert.equal(await todo.locator('[data-status=queued]').count(), 3)
    const threads = await chat.locator('.chat-thread').all()
    assert.equal(threads.length, 2)
    for (const thread of threads) {
      await thread.getByRole('textbox').fill('Call get_demo_time and tell me the current UTC time.')
    }
    return { todo, threads }
  }))
  const start = performance.now()
  const results = await Promise.all(pages.flatMap(({ todo, threads }) => [
    measure('todo batch', async () => {
      await todo.getByRole('button', { name: 'Solve todos' }).click()
      await todo.locator('[data-status=running]').nth(2).waitFor({ timeout })
      await todo.locator('[data-status=done], [data-status=error]').nth(2).waitFor({ timeout })
      const statuses = await todo.locator('.status').allTextContents()
      const answers = await todo.locator('.result').allTextContents()
      assert.deepEqual(statuses, ['done', 'done', 'done'], JSON.stringify(answers))
      assert.deepEqual(answers, ['42', '221', '624'])
      return { statuses: ['queued', 'running', 'done'], todos: answers.length }
    }),
    ...threads.map((thread) => measure('chat', async () => {
      const send = thread.getByRole('button', { name: 'Send' })
      await send.and(thread.locator(':enabled')).waitFor({ timeout })
      await send.evaluate((button) => button.click())
      await thread.locator('.tool-call').getByText('get_demo_time').waitFor({ timeout })
      await thread.locator('.tool-call + p [data-status=complete]').waitFor({ timeout })
      assert.match(await thread.locator('.tool-call + p').innerText(), /\d/)
      return { tool: 'get_demo_time', finalText: true }
    })),
  ]))
  const elapsedMs = Math.round(performance.now() - start)
  const failures = results.filter((result) => result.error)
  const todos = results.reduce((total, result) => total + (result.todos ?? 0), 0)
  const chats = results.filter((result) => result.finalText).length
  const successes = todos + chats
  console.log(JSON.stringify({
    batches, elapsedMs, todos, chats, failures: failures.length,
    perSecond: Number((1000 * successes / Math.max(1, elapsedMs)).toFixed(2)),
    results,
  }, null, 2))
  if (failures.length) process.exitCode = 1
} finally {
  await browser.close()
}
