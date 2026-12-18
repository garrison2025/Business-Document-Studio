import { useEffect } from 'react'
import { QuickMarkup } from './QuickMarkup'
import { WorkspaceRail } from './WorkspaceRail'

export type Desk = 'quick' | 'invoice' | 'estimate' | 'quote'

export function DocumentDesk({ kind }: { kind: Desk }) {
  // BDS binds DOM events only after React restores the server-rendered form.
  // All form controls stay uncontrolled. BDS owns validation, draft data,
  // calculations, preview and the download bytes, just as before.
  useEffect(() => {
    document.body.dataset.preset = kind
    if (!document.getElementById('bds-original-engine')) {
      const engine = document.createElement('script')
      engine.id = 'bds-original-engine'
      engine.type = 'module'
      engine.src = '/workspace/studio.mjs'
      document.head.append(engine)
      const menu = document.createElement('script')
      menu.type = 'module'
      menu.src = '/workspace/workspace-menu.mjs'
      document.head.append(menu)
    }
  }, [kind])
  const publicTool = kind === 'quick' ? undefined : `/${kind}-generator/`
  return <div className="bds-native-desk bds-composer" data-a7s-renderer="tanstack-react">
    <WorkspaceRail active={kind} />
    <div className="bds-studio-main"><QuickMarkup publicTool={publicTool} kind={kind} /></div>
  </div>
}
export function bdsHead(editor = false) {
  return {
    meta: [
      { title: editor ? 'Document Desk | Business Document Studio' : 'Business Document Studio | Document desk' },
      { name: 'robots', content: 'noindex,nofollow' },
      { name: 'description', content: 'Create business documents locally, with full live previews and document downloads.' },
    ],
    links: (editor ? ['/workspace/studio.css', '/d1.css', '/a7s-editorial.css'] : ['/a7s-editorial.css', '/a7s-desk.css'])
      .concat('/a7s-workbench.css').map((href) => ({ rel: 'stylesheet', href })),
  }
}
