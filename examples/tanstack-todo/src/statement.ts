import { createCloudClient, renderKeikiTool } from '@onkeiki/agents/cloud'
import { createServerFn } from '@tanstack/react-start'
import { Schema } from 'effect'
import { agentId } from '../keiki/_generated/agent'
import { demoUserSession } from './keiki-auth'

const rows = [
  { date: '2026-11-02', description: 'Payroll', category: 'Income', cents: 320000 },
  { date: '2026-11-03', description: 'Rent', category: 'Housing', cents: -125000 },
  { date: '2026-11-05', description: 'Market', category: 'Groceries', cents: -10259 },
  { date: '2026-11-12', description: 'Rail pass', category: 'Transport', cents: -8900 },
  { date: '2026-11-22', description: 'Market', category: 'Groceries', cents: -7641 },
]

const ui = Schema.Struct({
  title: Schema.NonEmptyString,
  summary: Schema.NonEmptyString,
  categories: Schema.Array(Schema.Literals(['Housing', 'Groceries', 'Transport'])),
})

export const askStatement = createServerFn({ method: 'POST' })
  .validator(Schema.decodeUnknownSync(Schema.NonEmptyString.check(Schema.isMaxLength(500))))
  .handler(async ({ data }) => {
    const apiKey = process.env.KEIKI_API_KEY
    if (!apiKey || !(await demoUserSession()).data.userId) throw new Error('Unauthorized')
    const cloud = createCloudClient({ apiKey, baseUrl: process.env.KEIKI_PLATFORM_URL })
    const { title, summary, categories } = await renderKeikiTool({
      complete: (input) => cloud.completions({ ...input, agentId }),
      name: 'show_statement', description: 'Render the statement table and a chart of selected expense categories',
      schema: ui, settle: true, busyRetry: { maxRetries: 5, initialDelayMs: 50 },
      messages: [{ role: 'user', content: `Give a concise analysis of this synthetic statement. Amounts are cents. Select the expense categories to chart. Answer this question: ${data}\nStatement: ${JSON.stringify(rows)}` }],
    }).catch(() => { throw new Error('Statement analysis failed') })
    const chart = [...new Set(categories)].map((category) => ({
      category, cents: -rows.reduce((sum, row) => row.category === category ? sum + row.cents : sum, 0),
    }))
    return { title, summary, rows, chart }
  })
