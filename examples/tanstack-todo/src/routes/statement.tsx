import { createFileRoute, Link } from '@tanstack/react-router'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { askStatement } from '../statement'
import './todo.css'

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

export const Route = createFileRoute('/statement')({ component: Statement })

function Statement() {
  const [question, setQuestion] = useState('What are my main expenses this month?')
  const answer = useMutation({ mutationFn: (data: string) => askStatement({ data }) })
  const max = Math.max(1, ...(answer.data?.chart ?? []).map(({ cents }) => cents))
  return <main>
    <Link to="/">Math Todo</Link>
    <p className="eyebrow">AGENT CLOUD / GENERATED UI</p>
    <h1>Bank statement</h1>
    <p>Ask about a fictional November statement. The agent decides what to summarize and chart.</p>
    <form onSubmit={(event) => { event.preventDefault(); answer.mutate(question) }}>
      <label htmlFor="statement-question">Question</label>
      <input id="statement-question" value={question} maxLength={500} onChange={(event) => setQuestion(event.target.value)} />
      <button disabled={answer.isPending || !question.trim()}>Analyze statement</button>
    </form>
    {answer.isPending && <p role="status">Analyzing statement…</p>}
    {answer.error && <p role="alert">{answer.error.message}</p>}
    {answer.data && <section aria-label="Generated statement">
      <h2>{answer.data.title}</h2>
      <p>{answer.data.summary}</p>
      <table><thead><tr><th>Date</th><th>Description</th><th>Category</th><th>Amount</th></tr></thead>
        <tbody>{answer.data.rows.map((row) => <tr key={row.date}>
          <td>{row.date}</td><td>{row.description}</td><td>{row.category}</td><td>{money.format(row.cents / 100)}</td>
        </tr>)}</tbody>
      </table>
      <h3>Expenses by category</h3>
      <ul>{answer.data.chart.map(({ category, cents }) => <li key={category}>
        <span>{category}</span><meter aria-label={category} max={max} value={cents} /><strong>{money.format(cents / 100)}</strong>
      </li>)}</ul>
    </section>}
  </main>
}
