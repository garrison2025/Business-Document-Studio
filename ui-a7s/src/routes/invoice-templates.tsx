import { createFileRoute } from '@tanstack/react-router'
import { LibraryDesk } from '../bds/LibraryDesk'

export const Route = createFileRoute('/invoice-templates')({
  head: () => ({
    meta: [
      { title: 'Template Library | Business Document Studio' },
      { name: 'robots', content: 'noindex,nofollow' },
    ],
    links: ['/site.css','/d1.css','/a7s-editorial.css','/a7s-workbench.css','/a7s-library-desk.css'].map((href) => ({ rel: 'stylesheet', href })),
  }),
  component: LibraryDesk,
  headers: () => ({ 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' }),
})
