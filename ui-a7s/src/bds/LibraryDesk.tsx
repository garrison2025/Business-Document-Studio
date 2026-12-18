import { useRef, useState } from 'react'
import entries from './library-index.json'
import { LibraryDirectory } from './LibraryDirectory'
import { WorkspaceRail } from './WorkspaceRail'

const kinds = [
  { id:'all', name:'All documents' }, { id:'invoice', name:'Invoices' },
  { id:'estimate', name:'Estimates' }, { id:'quote', name:'Quotes' },
  { id:'receipt', name:'Receipts' }, { id:'other', name:'Other documents' },
]

export function LibraryDesk() {
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState('all')
  const [selected, setSelected] = useState(entries[0]?.id ?? '')
  const [mobile, setMobile] = useState<'list' | 'preview'>('list')
  const [showAll, setShowAll] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const preview = useRef<HTMLElement>(null)
  const terms = query.normalize('NFKC').toLowerCase().match(/[a-z0-9]+/g) ?? []
  const isFullList = showAll || kind !== 'all' || terms.length > 0
  const matches = entries.filter(d => (isFullList || d.featured) && (kind === 'all' || d.kind === kind) && terms.every(w => (d.keywords.normalize('NFKC').toLowerCase().match(/[a-z0-9]+/g) ?? []).some(k => k.startsWith(w))))
  const active = matches.find(d => d.id === selected) ?? matches[0]

  const choose = (id: string) => {
    setSelected(id)
    setMobile('preview')
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 740px)').matches) {
      requestAnimationFrame(() => { preview.current?.focus(); preview.current?.scrollIntoView({block:'start'}) })
    }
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
              <button type="button" onClick={() => { setQuery(''); setKind('all'); setShowAll(false); input.current?.focus() }}>Clear</button>
            </div>
            <label htmlFor="library-kind">Type</label>
            <select id="library-kind" value={kind} onChange={e => setKind(e.currentTarget.value)}>
              {kinds.map(k => <option key={k.id} value={k.id}>{k.name}</option>)}
            </select>
            <p role="status">{matches.length} {isFullList ? (matches.length === 1 ? 'template' : 'templates') : 'featured templates'}</p>
            {!isFullList && <button className="bds-show-all" type="button" onClick={() => {setShowAll(true); input.current?.focus()}}>Browse all {entries.length} templates</button>}
          </div>
          <ul className="bds-file-list" data-expanded={isFullList ? "true" : undefined}>
            {matches.map(d => <li key={d.id}><button type="button" aria-pressed={active?.id === d.id} onClick={() => choose(d.id)}>
              <span><strong>{d.title}</strong><small>{d.kind} · {d.downloads.map(x => x.label.split(' ')[0]).filter((v,i,a)=>a.indexOf(v)===i).join(' / ')}</small></span><b aria-hidden="true">›</b>
            </button></li>)}
          </ul>
          {matches.length === 0 && <p className="bds-file-empty">No matching templates. Clear the filters or browse the full directory below.</p>}
        </section>
        <section className="bds-file-stage" aria-labelledby="active-file-title" tabIndex={-1} ref={preview}>
          {active ? <>
            <div className="bds-file-toolbar">
              <div><button className="bds-file-back" type="button" onClick={()=>{
                setMobile('list')
                requestAnimationFrame(()=>input.current?.focus())
              }}>‹ Back to list</button><p>EXAMPLE PREVIEW</p><h2 id="active-file-title">{active.title}</h2></div>
              <div className="bds-file-actions">
                {[...active.downloads].sort((a,b)=>Number(b.label==='Word')-Number(a.label==='Word')).map(file => <a key={file.href} href={file.href} download aria-label={`Download blank ${active.title} as ${file.label}`}>Download {file.label}</a>)}
                <a className="bds-file-primary" href={active.layout ? `/workspace/invoice-generator/?design=${encodeURIComponent(active.id.slice(6))}` : active.editor} aria-label={`Create ${active.title} online`}>Create online</a>
              </div>
            </div>
            <figure className="bds-file-paper">
              {active.featured ? <a href={active.example} aria-label={`Preview ${active.title} example`}>
                <img src={`/a7s-ui/template-preview/${active.id}.png`} alt={`Fictional example of ${active.title}`} />
              </a> : active.sample ? <div className="bds-compact-sample" aria-label={`Fictional example of ${active.title}`}>
                <p>FICTIONAL EXAMPLE</p>
                <dl>{active.sample.rows.map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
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
