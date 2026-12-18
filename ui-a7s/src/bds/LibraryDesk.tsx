import { useRef, useState } from 'react'
import entries from './library-entries.json'
import { LibraryDirectory } from './LibraryDirectory'
import { WorkspaceRail } from './WorkspaceRail'

const kinds = [
  { id:'all', name:'All documents' }, { id:'invoice', name:'Invoices' },
  { id:'estimate', name:'Estimates' }, { id:'quote', name:'Quotes' },
  { id:'receipt', name:'Receipts' },
]

export function LibraryDesk() {
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState('all')
  const [selected, setSelected] = useState(entries[0]?.id ?? '')
  const [mobile, setMobile] = useState<'list' | 'preview'>('list')
  const input = useRef<HTMLInputElement>(null)
  const preview = useRef<HTMLElement>(null)
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const matches = entries.filter(d => (kind === 'all' || d.kind === kind) && terms.every(w => d.keywords.includes(w)))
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
        <div><p>WORKSPACE / TEMPLATES</p><h1>Template library</h1></div>
        <nav aria-label="Full directory"><a href="#by-format">By format ↗</a><a href="#by-industry">By industry ↗</a><a href="/workspace/invoice-templates/" aria-label="Open in workspace">Invoice styles ↗</a></nav>
      </header>
      <div className="bds-library-split" data-mobile-view={mobile}>
        <section className="bds-file-pane" aria-labelledby="file-pane-title">
          <div className="bds-file-filter">
            <h2 id="file-pane-title">Documents</h2>
            <label htmlFor="library-search">Search templates</label>
            <div className="bds-file-search">
              <input id="library-search" ref={input} type="search" value={query} autoComplete="off" placeholder="e.g. plumbing" onChange={e => setQuery(e.currentTarget.value)} />
              <button type="button" onClick={() => { setQuery(''); setKind('all'); input.current?.focus() }}>Clear</button>
            </div>
            <label htmlFor="library-kind">Type</label>
            <select id="library-kind" value={kind} onChange={e => setKind(e.currentTarget.value)}>
              {kinds.map(k => <option key={k.id} value={k.id}>{k.name}</option>)}
            </select>
            <p role="status">{matches.length} {matches.length === 1 ? 'template' : 'templates'}</p>
          </div>
          <ul className="bds-file-list">
            {matches.map(d => <li key={d.id}><button type="button" aria-pressed={active?.id === d.id} onClick={() => choose(d.id)}>
              <span><strong>{d.title}</strong><small>{d.kind} · Word / Online</small></span><b aria-hidden="true">›</b>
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
                <a href={active.word} download aria-label={`Download blank ${active.title} as Word`}>Download Word</a>
                <a className="bds-file-primary" href={active.editor} aria-label={`Create ${active.title} online`}>Create online</a>
              </div>
            </div>
            <figure className="bds-file-paper">
              <a href={active.example} aria-label={`Preview ${active.title} example`}>
                <img src={`/a7s-ui/template-preview/${active.id}.png`} alt={`Fictional example of ${active.title}`} />
              </a>
              <figcaption><a href={active.example}>Open full example ↗</a></figcaption>
            </figure>
          </> : <div className="bds-file-toolbar"><h2 id="active-file-title">No template selected</h2></div>}
        </section>
      </div>
      <LibraryDirectory />
    </main>
  </div>
}
