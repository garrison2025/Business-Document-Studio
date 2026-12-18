import { createFileRoute } from '@tanstack/react-router'
import { WorkbenchHome } from '../bds/WorkbenchHome'
import { bdsHead } from '../bds/DocumentDesk'

export const Route = createFileRoute('/')({
  head: () => bdsHead(),
  component: function Home() {
    return <WorkbenchHome />
  },
  headers: () => ({ 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' }),
})
