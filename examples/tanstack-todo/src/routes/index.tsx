import { createFileRoute, Link } from '@tanstack/react-router'
import { MutationObserver, useQueryClient } from '@tanstack/react-query'
import { keikiMutationOptions } from '@onkeiki/tanstack/client'
import { useState } from 'react'
import { keikiTools } from '../../keiki/_generated/tanstack-start'
import './todo.css'

type Equation = Parameters<typeof keikiTools['api.tasks.solve']>[0]['data']
type Todo = {
  id: number
  equation: Equation
  status: 'queued' | 'running' | 'done' | 'error'
  result?: string
}

const seed: Todo[] = [
  { id: 1, equation: { left: 18, operator: '+', right: 24 }, status: 'queued' },
  { id: 2, equation: { left: 17, operator: '*', right: 13 }, status: 'queued' },
  { id: 3, equation: { left: 1000, operator: '-', right: 376 }, status: 'queued' },
]

export const Route = createFileRoute('/')({ component: TodoApp })

function TodoApp() {
  const queryClient = useQueryClient()
  const [todos, setTodos] = useState(seed)
  const update = (id: number, status: Todo['status'], result?: string) =>
    setTodos((previous) => previous.map((todo) => todo.id === id ? { ...todo, status, result } : todo))

  async function solveAll() {
    const queue = todos.filter(({ status }) => status === 'queued' || status === 'error')
    await Promise.all(queue.map(async ({ id, equation }) => {
      update(id, 'running')
      const observer = new MutationObserver(queryClient, {
        ...keikiMutationOptions((options: { data: Equation }) =>
          keikiTools['api.tasks.solve']({ ...options, headers: { 'x-todo-item': String(id) } })),
        onSuccess: ({ answer }) => update(id, 'done', String(answer)),
        onError: (error) => update(id, 'error', error.message),
      })
      await observer.mutate(equation).catch(() => {})
    }))
  }

  return <main>
    <nav><Link to="/statement">Bank statement</Link> · <Link to="/chat">Agent chat</Link></nav>
    <p className="eyebrow">AGENT CLOUD / SANDBOX EXECUTION</p>
    <h1>Math Todo</h1>
    <p>Send a batch of equations to the agent and watch the results arrive.</p>
    <button onClick={solveAll} disabled={todos.some(({ status }) => status === 'running')}>Solve todos</button>
    <ul aria-live="polite">
      {todos.map(({ id, equation, status, result }) => <li key={id}>
        <strong>{equation.left} {equation.operator === '*' ? '×' : equation.operator} {equation.right}</strong>
        <span className="result">{result ?? '—'}</span>
        <span className="status" data-status={status}>{status}</span>
      </li>)}
    </ul>
  </main>
}
