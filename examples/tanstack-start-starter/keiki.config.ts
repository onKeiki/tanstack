import { AgentKit } from '@onkeiki/agents'
import { greet } from './keiki/tasks'

const apiKey = process.env.KEIKI_API_KEY
if (!apiKey) throw new Error('Set KEIKI_API_KEY')
const name = process.env.KEIKI_AGENT_NAME?.trim()
if (!name) throw new Error('Set KEIKI_AGENT_NAME to a unique name for this app')

export const kit = AgentKit.create({
  apiKey,
  name,
  agent: {
    model: 'openai/gpt-4.1-mini',
    systemPrompt: () => 'Greet the user using the greet tool.',
    tools: [greet],
  },
})
