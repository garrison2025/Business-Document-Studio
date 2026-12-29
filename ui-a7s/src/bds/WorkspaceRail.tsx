import type { Desk } from './DocumentDesk'
const create = [
  { key: 'quick', label: 'Quick create', href: '/workspace/', mark: 'Q' },
  { key: 'invoice', label: 'Invoices', href: '/workspace/invoice-generator/', mark: 'I' },
  { key: 'quote', label: 'Quotes', href: '/workspace/quote-generator/', mark: 'Q' },
  { key: 'estimate', label: 'Estimates', href: '/workspace/estimate-generator/', mark: 'E' },
] as const
const use = [
  ['Invoice tracker', '/workspace/tracker.html', 'T'],
  ['Receipts & credits', '/workspace/settlements.html', 'R'],
  ['Industry documents', '/workspace/industry.html', 'D'],
  ['Orders & deliveries', '/workspace/operations.html', 'O'],
  ['Templates', '/invoice-templates/', 'L'],
  ['Calculators', '/workspace/invoice-calculator/', 'C'],
]
export function WorkspaceRail({ active }: { active?: Desk | 'library' }) {
  return <aside className="bds-studio-rail" aria-label="Studio navigation">
    <a href="/" className="bds-studio-brand"><span aria-hidden="true">I</span><strong>Invoice<br />Builder Kit</strong></a>
    <nav aria-label="Create documents">
      <h2>Create</h2>
      {create.map(({key,label,href,mark}) => <a href={href} key={key} data-desk-kind={key} aria-current={active === key ? 'page' : undefined}><i aria-hidden="true">{mark}</i>{label}</a>)}
    </nav>
    <nav aria-label="Workspace shortcuts">
      <h2>Workspace</h2>
      {use.map(([label,href,mark]) => <a href={href} key={href} aria-current={active === 'library' && label === 'Templates' ? 'page' : undefined}><i aria-hidden="true">{mark}</i>{label}</a>)}
    </nav>
    <p className="bds-rail-note"><span aria-hidden="true"></span>Local workspace<br /><small>Data stays in this browser.</small></p>
  </aside>
}
