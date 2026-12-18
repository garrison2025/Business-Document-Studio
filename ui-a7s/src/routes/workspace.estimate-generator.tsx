import { createFileRoute } from '@tanstack/react-router'
import { DocumentDesk, bdsHead } from '../bds/DocumentDesk'

export const Route = createFileRoute('/workspace/estimate-generator')({
  head: () => bdsHead(true),
  component: () => <DocumentDesk kind="estimate" />,
  headers: () => ({ 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' }),
})
