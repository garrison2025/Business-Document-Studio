import { destination, normalize } from './document-search.mjs'
import { useRef, useState } from 'react'
import entries from './library-index.json'
import { LibraryDirectory } from './LibraryDirectory'
import { WorkspaceRail } from './WorkspaceRail'

const kinds = [
  { id:'all', name:'All documents' }, { id:'invoice', name:'Invoices' },
  { id:'estimate', name:'Estimates' }, { id:'quote', name:'Quotes' },
  { id:'receipt', name:'Receipts' }, { id:'other', name:'Other documents' },
]

const formats = [
  { id:'all', name:'All formats' }, { id:'docx', name:'Word (DOCX)' },
  { id:'xlsx', name:'Excel (XLSX)' }, { id:'pdf', name:'PDF' },
  { id:'google-docs', name:'Google Docs import' }, { id:'google-sheets', name:'Google Sheets import' },
] as const
type Format = typeof formats[number]['id']
type Download = typeof entries[number]['downloads'][number]

// Build facets from actual downloadable URLs, not claims in preview text.
function formatIds(file: Download): Format[] {
  const ids: Format[] = []
  if (/\.docx$/i.test(file.href)) ids.push('docx')
  if (/\.xlsx$/i.test(file.href)) ids.push('xlsx')
  if (/\.pdf$/i.test(file.href)) ids.push('pdf')
  if (ids.includes('docx') && file.href.startsWith('/invoice-templates/google-docs/')) ids.push('google-docs')
  if (ids.includes('xlsx') && file.href.startsWith('/invoice-templates/google-sheets/')) ids.push('google-sheets')
  return ids
}
const aliases = new Map<string, Format>([
  ['word','docx'], ['docx','docx'], ['excel','xlsx'], ['xlsx','xlsx'], ['pdf','pdf'],
])
const synonyms = new Map([
  ['invoices','invoice'], ['invoicing','invoice'], ['estimates','estimate'], ['quotes','quote'],
  ['quotation','quote'], ['quotations','quote'], ['receipts','receipt'], ['templates','template'],
  ['videographer','videography'], ['photographer','photography'], ['electrician','electrical'],
  ['plumber','plumbing'], ['roofer','roofing'], ['bookkeeping','bookkeeper'],
])
const words = (text: string) => (normalize(text).match(/[a-z0-9]+/g) ?? [])
  .map(word => synonyms.get(word) ?? word)
const industryLabel = (slug: string) => slug.split('-').map(word =>
  ['hvac','dj'].includes(word) ? word.toUpperCase() : word.charAt(0).toUpperCase()+word.slice(1)
).join(' ')
const searchable = entries.map(doc => ({
  doc,
  industry: doc.example.match(/^\/(?:invoice|estimate|quote)\/([^/]+)\/$/)?.[1],
  formats: new Set(doc.downloads.flatMap(formatIds)),
  keywords: words([doc.keywords,doc.kind,'template',...(doc.charges ?? []).map(row=>row[0])].join(' ')),
}))
const industries = [...new Set(searchable.flatMap(entry => entry.industry ? [entry.industry] : []))].sort()
const availableFormats = formats.filter(format => format.id === 'all' || searchable.some(entry => entry.formats.has(format.id)))

export function LibraryDesk() {
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState('all')
  const [industry, setIndustry] = useState('all')
  const [format, setFormat] = useState<Format>('all')
  const [selected, setSelected] = useState(entries[0]?.id ?? '')
  const [mobile, setMobile] = useState<'list' | 'preview'>('list')
  const [showAll, setShowAll] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const preview = useRef<HTMLElement>(null)
  const terms = words(query)
  const target = destination(query)
  const tool = target && !entries.some(doc => doc.example === target) &&
    kind === 'all' && industry === 'all' && format === 'all' ? target : undefined
  const isFullList = showAll || kind !== 'all' || industry !== 'all' || format !== 'all' || terms.length > 0
  const matches = searchable.filter(entry =>
    (isFullList || entry.doc.featured) &&
    (kind === 'all' || entry.doc.kind === kind) &&
    (industry === 'all' || entry.industry === industry) &&
    (format === 'all' || entry.formats.has(format)) &&
    (target ? entry.doc.example === target : terms.every(term => {
      const fileFormat = aliases.get(term)
      return fileFormat ? entry.formats.has(fileFormat) : entry.keywords.some(keyword => keyword.startsWith(term))
    }))
  ).map(entry => entry.doc)
  const active = matches.find(d => d.id === selected) ?? matches[0]

  const orderedDownloads = [...(active?.downloads ?? [])].sort((a,b) => {
    const priority = (file: Download) =>
      (format !== 'all' && formatIds(file).includes(format) ? 2 : 0) + Number(file.label === 'Word')
    return priority(b)-priority(a)
  })
  const downloadLabel = (file: Download) => {
    const ids = formatIds(file)
    if (ids.includes('google-docs')) return 'DOCX for Google Docs import'
    if (ids.includes('google-sheets')) return 'XLSX for Google Sheets import'
    return file.label
  }

  const choose = (id: string) => {
    setSelected(id)
    setMobile('preview')
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 740px)').matches) {
      requestAnimationFrame(() => { preview.current?.focus(); preview.current?.scrollIntoView({block:'start'}) })
    }
  }

  const jumpToPreview = () => {
    setMobile('preview')
    requestAnimationFrame(() => {
      const heading = preview.current?.querySelector<HTMLElement>('#active-file-title')
      heading?.focus({preventScroll:true})
      heading?.scrollIntoView({block:'nearest'})
    })
  }

  return <div className="bds-composer bds-library-desk" data-a7s-renderer="tanstack-react">
    <WorkspaceRail active="library" />
    <main id="main-content" className="bds-library-work">
      <header className="bds-library-title">
        <div>
          <nav className="bds-library-breadcrumb" aria-label="Breadcrumb">
            <ol role="list" itemScope itemType="https://schema.org/BreadcrumbList">
              <li itemProp="itemListElement" itemScope itemType="https://schema.org/ListItem">
                <a itemProp="item" href="/"><span itemProp="name">All tools</span></a><meta itemProp="position" content="1" />
              </li>
              <li itemProp="itemListElement" itemScope itemType="https://schema.org/ListItem" aria-current="page">
                <span aria-hidden="true"> / </span><span itemProp="name">Templates</span><meta itemProp="position" content="2" />
              </li>
            </ol>
          </nav>
          <h1>Template library</h1>
        </div>
        <nav aria-label="Full directory"><a href="#by-format">By format ↗</a><a href="#by-industry">By industry ↗</a><a href="/workspace/invoice-templates/" aria-label="Open in workspace">Invoice styles ↗</a></nav>
      </header>
      <div className="bds-library-split" data-mobile-view={mobile}>
        <section className="bds-file-pane" aria-labelledby="file-pane-title">
          <div className="bds-file-filter">
            <h2 id="file-pane-title">Documents</h2>
            <label htmlFor="library-search">Search templates</label>
            <div className="bds-file-search">
              <input id="library-search" ref={input} type="search" value={query} autoComplete="off" placeholder="e.g. plumbing" onChange={e => setQuery(e.currentTarget.value)} />
              <button type="button" onClick={() => { setQuery(''); setKind('all'); setIndustry('all'); setFormat('all'); setShowAll(false); input.current?.focus() }}>Clear</button>
            </div>
            <div className="bds-file-facets">
              <div>
                <label htmlFor="library-kind">Type</label>
                <select id="library-kind" value={kind} onChange={e => setKind(e.currentTarget.value)}>
                  {kinds.map(k => <option key={k.id} value={k.id}>{k.name}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="library-format">File format</label>
                <select id="library-format" value={format} onChange={e => setFormat(e.currentTarget.value as Format)}>
                  {availableFormats.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
              </div>
              <div className="bds-file-industry">
                <label htmlFor="library-industry">Industry</label>
                <select id="library-industry" value={industry} onChange={e => setIndustry(e.currentTarget.value)}>
                  <option value="all">All industries</option>
                  {industries.map(value => <option key={value} value={value}>{industryLabel(value)}</option>)}
                </select>
              </div>
            </div>
            {tool ? <p role="status">1 tool</p> : <p role="status">{matches.length} {isFullList ? (matches.length === 1 ? 'template' : 'templates') : 'featured templates'}</p>}
            {!isFullList && <button className="bds-show-all" type="button" onClick={() => {setShowAll(true); input.current?.focus()}}>Browse all {entries.length} templates</button>}
          </div>
          <ul className="bds-file-list" data-expanded={isFullList ? "true" : undefined}>
            {matches.map(d => <li key={d.id}><button type="button" aria-pressed={active?.id === d.id} onClick={() => choose(d.id)}>
              <span><strong>{d.title}</strong><small>{d.kind} · {d.downloads.map(x => x.label.split(' ')[0]).filter((v,i,a)=>a.indexOf(v)===i).join(' / ')}</small></span><b aria-hidden="true">›</b>
            </button>{active?.id === d.id && <a className="bds-file-preview-jump" href="#active-file-title" onClick={event => { event.preventDefault(); jumpToPreview() }}>Jump to selected preview</a>}</li>)}
          </ul>
          {tool ? <p className="bds-file-empty"><a href={tool}>Open {tool.split('/').filter(Boolean).pop()?.replaceAll('-', ' ')} →</a></p> : matches.length === 0 && <p className="bds-file-empty">No matching templates. Clear the filters or browse the full directory below.</p>}
        </section>
        <section className="bds-file-stage" aria-labelledby="active-file-title" tabIndex={-1} ref={preview}>
          {active ? <>
            <div className="bds-file-toolbar">
              <div><button className="bds-file-back" type="button" onClick={()=>{
                setMobile('list')
                requestAnimationFrame(()=>input.current?.focus())
              }}>‹ Back to list</button><p>EXAMPLE PREVIEW</p><h2 id="active-file-title" tabIndex={-1}>{active.title}</h2></div>
              <div className="bds-file-actions">
                {orderedDownloads.map(file => <a key={file.href} href={file.href} download aria-label={`Download blank ${active.title} as ${downloadLabel(file)}`}>Download {downloadLabel(file)}</a>)}
                <a className="bds-file-primary" href={active.layout ? `/workspace/invoice-generator/?design=${encodeURIComponent(active.id.slice(6))}` : active.editor} aria-label={`Create ${active.title} online`}>Create online</a>
              </div>
            </div>
            <figure className="bds-file-paper">
              {active.featured ? <a href={active.example} aria-label={`Preview ${active.title} example`}>
                <img src={`/a7s-ui/template-preview/${active.id}.png`} alt={`Fictional example of ${active.title}`} />
              </a> : active.sample ? <div className="bds-compact-sample" aria-label={`Fictional example of ${active.title}`}>
                <p>FICTIONAL EXAMPLE</p>
                {active.charges?.length ? <ul className="catalog-charges">
                  {active.charges.map(([description,quantity,gross],index)=><li key={index}>
                    <strong>{description}</strong><span>{quantity}</span><b>{gross}</b>
                  </li>)}
                </ul> : null}
                <dl>{!active.charges?.length && active.sample.rows.map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
                {active.sample.total && <div><dt>Example total</dt><dd>{active.sample.total}</dd></div>}</dl>
              </div> : <p className="bds-compact-sample">{active.layout ? 'Edit this style with your own invoice details, or download its blank Word file.' : 'Open the template page for its example and format details.'}</p>}
              <figcaption><a href={active.example} aria-label={active.featured ? undefined : `Preview ${active.title} example`}>{active.layout?'Open Word template page':'Open full example'} ↗</a></figcaption>
            </figure>
          </> : <div className="bds-file-toolbar"><h2 id="active-file-title">No template selected</h2></div>}
        </section>
      </div>
      <LibraryDirectory />
    </main>
  </div>
}
