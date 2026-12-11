import { keikiMutationOptions } from '@onkeiki/tanstack/client'
import { useMutation } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { keikiTools } from '../../keiki/_generated/tanstack-start'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  const greet = useMutation(keikiMutationOptions(keikiTools['api.tasks.greet']))
  return <main>
    <h1>Keiki Start</h1>
    <button disabled={greet.isPending} onClick={() => greet.mutate({ name: 'TanStack' })}>Run greeting tool</button>
    {greet.data && <p role="status">{greet.data.greeting}</p>}
    {greet.error && <p role="alert">{greet.error.message}</p>}
  </main>
}
