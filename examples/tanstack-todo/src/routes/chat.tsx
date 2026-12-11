import { createFileRoute, Link } from '@tanstack/react-router'
import {
  AssistantRuntimeProvider, ComposerPrimitive, MessagePrimitive, ThreadPrimitive, useLocalRuntime,
} from '@assistant-ui/react'
import { useState } from 'react'
import { chatAdapter, CHAT_MESSAGE_LIMIT } from '../chat'
import './todo.css'

export const Route = createFileRoute('/chat')({ component: Chat })

function Chat() {
  return <main>
    <Link to="/">Math Todo</Link>
    <p className="eyebrow">AGENT CLOUD / STREAMING</p>
    <h1>Agent chat</h1>
    <p>Send a message in each conversation to see them stream independently.</p>
    <div className="chat-grid"><Conversation id="one" /><Conversation id="two" /></div>
  </main>
}

function Conversation({ id }: { id: string }) {
  const [adapter] = useState(chatAdapter)
  const runtime = useLocalRuntime(adapter)
  return <AssistantRuntimeProvider runtime={runtime}>
    <ThreadPrimitive.Root className="chat-thread" aria-label={`Conversation ${id}`}>
      <h2>Conversation {id}</h2>
      <ThreadPrimitive.Viewport className="chat-viewport">
        <ThreadPrimitive.Messages components={{ UserMessage, AssistantMessage }} />
      </ThreadPrimitive.Viewport>
      <ComposerPrimitive.Root className="chat-composer">
        <ComposerPrimitive.Input rows={2} maxLength={CHAT_MESSAGE_LIMIT} placeholder="Ask for the time…" aria-label={`Message ${id}`} />
        <ComposerPrimitive.Send>Send</ComposerPrimitive.Send>
        <ComposerPrimitive.Cancel>Stop</ComposerPrimitive.Cancel>
      </ComposerPrimitive.Root>
    </ThreadPrimitive.Root>
  </AssistantRuntimeProvider>
}

function UserMessage() {
  return <MessagePrimitive.Root className="chat-message"><strong>You</strong><MessagePrimitive.Parts /></MessagePrimitive.Root>
}

function AssistantMessage() {
  return <MessagePrimitive.Root className="chat-message">
    <strong>Agent</strong>
    <MessagePrimitive.Parts components={{ tools: { Fallback: ({ toolName, result }) =>
      <p className="tool-call"><code>{toolName}</code> → {String(result ?? 'Running…')}</p> } }} />
    <MessagePrimitive.Error><p role="alert">The agent could not complete this reply.</p></MessagePrimitive.Error>
  </MessagePrimitive.Root>
}
