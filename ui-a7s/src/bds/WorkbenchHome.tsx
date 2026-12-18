import { WorkspaceRail } from './WorkspaceRail'
const desks = [
  ['01', 'Invoice', 'Bill for completed work.', 'Create an invoice', '/workspace/invoice-generator/'],
  ['02', 'Quote', 'Send a clear price and scope.', 'Create a quote', '/workspace/quote-generator/'],
  ['03', 'Estimate', 'Set out expected project costs.', 'Create an estimate', '/workspace/estimate-generator/'],
]
export function WorkbenchHome() {
  return <div className="bds-composer bds-launcher" data-a7s-renderer="tanstack-react">
    <WorkspaceRail />
    <main className="bds-launch-main">
      <div className="bds-launch-top"><span>Workspace / Overview</span><a href="/workspace/">Open workspace</a><a href="/invoice-templates/">Template library ↗</a></div>
      <section className="bds-launch-head"><p>BUSINESS DOCUMENT STUDIO</p><h1>Document desk</h1><p>Start a document, or pick up where you left off in the tracker.</p></section>
      <div className="bds-launch-grid">
        <section className="bds-launch-list" aria-labelledby="new-document">
          <h2 id="new-document">Create a document</h2>
          {desks.map(([n,title,copy,label,href]) => <a className="bds-launch-row" href={href} key={href} aria-label={label}>
            <span>{n}</span><div><strong>{title}</strong><small>{copy}</small></div><b aria-hidden="true">↗</b>
          </a>)}
        </section>
        <section className="bds-launch-work" aria-labelledby="workspace-overview">
          <h2 id="workspace-overview">Your workspace</h2>
          <a href="/workspace/tracker.html"><strong>Invoice tracker</strong><span>View issued invoices and balances ↗</span></a>
          <a href="/workspace/invoice-templates/"><strong>Templates</strong><span>Browse industry and blank forms ↗</span></a>
          <a href="#tool-directory"><strong>Tool directory</strong><span>Find the rest of the toolkit ↗</span></a>
        </section>
      </div>
      <footer className="bds-launch-footer">No sign-in. No uploads. Your data stays on this device.</footer>
    </main>
  </div>
}
