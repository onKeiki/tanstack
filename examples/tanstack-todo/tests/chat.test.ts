import { expect, spyOn, test } from 'bun:test'
import type { ChatModelAdapter, ChatModelRunOptions, ThreadUserMessage } from '@assistant-ui/react'
import { chatAdapter, CHAT_MESSAGE_LIMIT } from '../src/chat'

function user(text: string): ThreadUserMessage {
  return {
    id: crypto.randomUUID(), role: 'user', createdAt: new Date(),
    content: [{ type: 'text', text }], attachments: [], metadata: { custom: {} },
  }
}

async function run(adapter: ChatModelAdapter, messages = [user('What time is it?')]) {
  const options: ChatModelRunOptions = {
    messages, runConfig: {}, context: {}, abortSignal: new AbortController().signal,
    unstable_getMessage: () => messages[messages.length - 1]!,
  }
  const result = adapter.run(options)
  if (!(Symbol.asyncIterator in result)) throw new Error('Expected a streaming adapter')
  const updates = []
  for await (const update of result) updates.push(update)
  return updates
}

type ChatDelta = { content: string } | {
  tool_calls: Array<{ id: string; function: { name: string; arguments: string } }>
}

function stream(delta: ChatDelta) {
  const finish_reason = 'tool_calls' in delta ? 'tool_calls' : 'stop'
  return new Response(`data: ${JSON.stringify({ choices: [{ delta, finish_reason }] })}\n\ndata: [DONE]\n\n`)
}

test('retries a busy continuation with the same tool result and renders the answer', async () => {
  const fetch = spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(stream({ tool_calls: [{ id: 'call-1', function: { name: 'get_demo_time', arguments: '{}' } }] }))
    .mockResolvedValueOnce(new Response(null, { status: 409, headers: { 'x-chat-retry': 'conversation_busy' } }))
    .mockResolvedValueOnce(stream({ content: 'Here is the time.' }))
  try {
    const updates = await run(chatAdapter())
    expect(fetch).toHaveBeenCalledTimes(3)
    expect(fetch.mock.calls[1]?.[1]?.body).toBe(fetch.mock.calls[2]?.[1]?.body)
    expect(JSON.parse(String(fetch.mock.calls[1]?.[1]?.body)).messages).toEqual([
      { role: 'tool', tool_call_id: 'call-1', content: expect.any(String) },
    ])
    expect(updates.at(-1)).toMatchObject({ content: [
      { type: 'tool-call', toolCallId: 'call-1' }, { type: 'text', text: 'Here is the time.' },
    ] })
  } finally {
    fetch.mockRestore()
  }
})

test('sends only the new message even when previous messages exceed request limits', async () => {
  const fetch = spyOn(globalThis, 'fetch').mockResolvedValueOnce(stream({ content: 'OK' }))
  try {
    const oversized = user('a'.repeat(CHAT_MESSAGE_LIMIT + 1))
    await expect(run(chatAdapter(), [oversized])).rejects.toThrow('Keep messages')
    expect(fetch).not.toHaveBeenCalled()
    await run(chatAdapter(), [...Array.from({ length: 61 }, () => oversized), user('New question')])
    expect(JSON.parse(String(fetch.mock.calls[0]?.[1]?.body)).messages).toEqual([
      { role: 'user', content: 'New question' },
    ])
  } finally {
    fetch.mockRestore()
  }
})

test('a fresh UI thread gets a new conversation without losing continuity within a mounted thread', async () => {
  const fetch = spyOn(globalThis, 'fetch').mockImplementation(async () => stream({ content: 'OK' }))
  try {
    const adapter = chatAdapter()
    await run(adapter)
    await run(adapter)
    await run(chatAdapter())
    const ids = fetch.mock.calls.map(([, init]) => JSON.parse(String(init?.body)).thread)
    expect(ids[0]).toMatch(/^[a-z0-9-]{36}$/)
    expect(ids[1]).toBe(ids[0])
    expect(ids[2]).not.toBe(ids[0])
  } finally {
    fetch.mockRestore()
  }
})
