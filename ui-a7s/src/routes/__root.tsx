import { HeadContent, Scripts, createRootRoute, useRouterState } from '@tanstack/react-router'
import type { ReactNode } from 'react'
const initialLocale = () => 'en'

import styles from '../style.css?url'

const defaultTitle = 'Business Document Studio'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: defaultTitle },
    ],
    links: [
      { rel: 'stylesheet', href: styles },
    ],
  }),
  shellComponent: Document,
  notFoundComponent: () => (
    <main>
      <h1>Page not found</h1>
      <a href="/">{defaultTitle}</a>
    </main>
  ),
})

function Document({ children }: { children: ReactNode }) {
  const path = useRouterState({ select: (s) => s.location.pathname })
  const desk = path.startsWith('/workspace')
  return (
    <html lang={initialLocale()} data-d1={desk ? 'editor' : 'home'}>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}
