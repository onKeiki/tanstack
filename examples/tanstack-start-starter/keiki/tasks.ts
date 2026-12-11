import { defineTool } from '@onkeiki/agents'
import { Effect, Schema } from 'effect'

export const greet = defineTool({
  description: 'Greet someone by name',
  input: Schema.Struct({ name: Schema.NonEmptyString.check(Schema.isMaxLength(80)) }),
  output: Schema.Struct({ greeting: Schema.String }),
  execute: ({ name }) => Effect.succeed({ greeting: `Hello, ${name}!` }),
})
