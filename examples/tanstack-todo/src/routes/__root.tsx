import { createRootRoute, HeadContent, Outlet, Scripts } from '@tanstack/react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'

export const Route = createRootRoute({
  head: () => ({ meta: [{ charSet: 'utf-8' }, { name: 'viewport', content: 'width=device-width, initial-scale=1' }, { title: 'Math Todo' }] }),
  component: Root,
})

function Root() {
  const [queryClient] = useState(() => new QueryClient())
  return <html lang="en"><head><HeadContent /></head><body>
    <QueryClientProvider client={queryClient}><Outlet /></QueryClientProvider>
    <Scripts />
  </body></html>
}
