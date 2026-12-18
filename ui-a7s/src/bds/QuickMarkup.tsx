// React UI from trusted BDS template; dynamic behavior remains in the unchanged BDS engine.
export function QuickMarkup({ publicTool, kind }: { publicTool?: string; kind: 'quick' | 'invoice' | 'estimate' | 'quote' }) {
  const title = { quick: 'Quick create', invoice: 'Create an invoice', quote: 'Create a quote', estimate: 'Create an estimate' }[kind]
  return <>
    <a className={"skip-link"} href={"#main-content"}>{"Skip to main content"}</a>
    <header className={"top"}>
      <div className={"brand"}>
        <span className={"mark"} aria-hidden={"true"}>{"D"}</span>
        <div>{"Business Document Studio"}
          <small>{"PRIVATE WORKSPACE"}</small>
        </div>
      </div>
      <span className={"privacy"}>{"● On-device only"}</span>
      <a className={"back"} href={"/workspace/tracker.html"}>{"Tracker"}</a>
      <button id={"theme"} type={"button"} aria-label={"Toggle color theme"} aria-pressed={"false"}>{"Theme"}</button>
      <details className={"workspace-menu"}>
        <summary>{"Tools"}</summary>
        <nav aria-label={"Workspace tools"}>
          <a href={"/"}>{"Public tool directory"}</a>
          <a id="desk-return-tool" href={publicTool || "/invoice-generator/"} hidden={!publicTool}>Back to this tool</a>
          <a href={"/workspace/"}>{"Quick Create"}</a>
          <a href={"/workspace/industry.html"}>{"Industry documents"}</a>
          <a href={"/workspace/settlements.html"}>{"Receipts & credit notes"}</a>
          <a href={"/workspace/operations.html"}>{"Orders & deliveries"}</a>
          <a href={"/workspace/tracker.html"}>{"Invoice tracker"}</a>
          <a href={"/workspace/invoice-templates/"}>{"Templates"}</a>
          <a href={"/workspace/invoice-calculator/"}>{"Calculators"}</a>
        </nav>
      </details>
    </header>
    <noscript>{"JavaScript is required to operate this local document editor."}</noscript>
    <main className={"document-desk"} id={"main-content"} tabIndex={-1} inert aria-busy={"true"}>
      <div className={"heading"}>
        <div>
          <p className="eyebrow" id="desk-kind-crumb">WORKSPACE / {kind.toUpperCase()}</p>
          <h1 id="desk-kind-title">{title}</h1>
          
        </div>
        <div className={"desk-primary-wrap"}>
          <div className={"desk-primary-actions"}>
            <button id={"save"} type={"button"}>{"Save draft"}</button>
            <button id={"pdf"} className={"primary"} type={"button"}>{"Download PDF"}</button>
          </div>
          <div className={"desk-save-state"}>
            <span id={"status"} role={"status"}>{"No draft saved."}</span>
            <span id={"error"} role={"alert"}></span>
          </div>
        </div>
      </div>
      <nav className={"workspace-shortcuts"} aria-label={"Related workspace tools"}>
        <a href={"/workspace/invoice-templates/"}>{"Templates"}</a>
        <a href={"/workspace/industry.html"}>{"Industry documents"}</a>
        <a href={"/workspace/settlements.html"}>{"Receipts"}</a>
        <a href={"/workspace/operations.html"}>{"Orders & deliveries"}</a>
        <a href={"/workspace/invoice-calculator/"}>{"Calculators"}</a>
      </nav>
      <p className={"notice"}>{"Invoice, estimate and quote only. No document is sent or marked paid."}</p>
      <div className={"desk-controls"}>
        <div className={"toolbar"}>
          <label>{"Document type"}
            <select id={"kind"}>
              <option value={"invoice"}>{"Invoice"}</option>
              <option value={"estimate"}>{"Estimate"}</option>
              <option value={"quote"}>{"Quote"}</option>
            </select>
          </label>
          <label>{"Currency"}
            <select id={"currency"}>
              <option>{"USD"}</option>
              <option>{"EUR"}</option>
              <option>{"GBP"}</option>
              <option>{"CAD"}</option>
              <option>{"AUD"}</option>
              <option>{"JPY"}</option>
              <option>{"KWD"}</option>
            </select>
          </label>
          <label>{"Document style"}
            <select id={"style"}>
              <option value={"classic"}>{"Classic"}</option>
              <option value={"modern"}>{"Modern"}</option>
              <option value={"minimal"}>{"Minimal"}</option>
            </select>
          </label>
          <div className={"tabs"}>
            <button type={"button"} id={"editTab"} aria-pressed={"true"}>{"Edit"}</button>
            <button type={"button"} id={"previewTab"} aria-pressed={"false"}>{"Preview"}</button>
          </div>
          <button type={"button"} id={"sample"}>{"Load example"}</button>
        </div>
      </div>
      <div className={"layout"}>
        <section id={"editor"} aria-label={"Document details"}>
          <div className={"desk-editor-label"}>{"Document settings"}</div>
          <div className={"panel"}>
            <div className={"sectionhead"}>
              <span>{"01"}</span>
              <h2>{"Business & customer"}</h2>
            </div>
            <div className={"fields"}>
              <label>{"From"}
                <input id={"business"} maxLength={160} placeholder={"Your business name"} autoComplete={"off"} />
              </label>
              <label>{"Bill / quote to"}
                <input id={"customer"} maxLength={160} placeholder={"Customer name"} autoComplete={"off"} />
              </label>
              <label>{"Document number"}
                <input id={"number"} maxLength={64} placeholder={{ quick:"INV-001", invoice:"INV-001", estimate:"EST-001", quote:"QUO-001" }[kind]} />
              </label>
              <label>{"Issue date"}
                <input id={"issueDate"} type={"date"} />
              </label>
              <label>
                <span id={"dueLabel"}>{"Due date"}</span>
                <input id={"dueDate"} type={"date"} />
              </label>
              <details className={"bds-logo-row wide"}>
                <summary>{"Business logo (optional)"}</summary>
                <div className={"fields"}>
                  <label>{"Logo (optional)"}
                    <input id={"documentLogo"} type={"file"} accept={"image/png,image/jpeg,image/webp"} />
                  </label>
                  <button id={"clearLogo"} type={"button"}>{"Remove logo"}</button>
                  <span id={"logoStatus"} role={"status"}></span>
                </div>
              </details>
            </div>
          </div>
          <div className={"panel"}>
            <div className={"sectionhead"}>
              <span>{"02"}</span>
              <h2>{"Line items"}</h2>
            </div>
            <p className={"tiny muted"}>{"Choose no discount, a fixed amount, or a percentage per item. Line discounts apply before document discount and tax."}</p>
            <div id={"items"}></div>
            <button className={"add"} type={"button"} id={"add"}>{"＋ Add item"}</button>
          </div>
          <div className={"panel"}>
            <div className={"sectionhead"}>
              <span>{"03"}</span>
              <h2>{"Adjustments & notes"}</h2>
            </div>
            <div className={"fields"}>
              <label>{"Document discount"}
                <input id={"discount"} inputMode={"decimal"} defaultValue={"0"} />
              </label>
              <label>{"Shipping"}
                <input id={"shipping"} inputMode={"decimal"} defaultValue={"0"} />
              </label>
              <label>{"Shipping tax %"}
                <input id={"shippingRate"} inputMode={"decimal"} defaultValue={"0"} />
              </label>
              <label className={"check"}>
                <input type={"checkbox"} id={"inclusive"} />{" Prices include tax"}
              </label>
              <label className={"wide"}>{"Notes / scope / terms"}
                <textarea id={"notes"} maxLength={5000} rows={3} placeholder={"Project details or payment terms"}></textarea>
              </label>
            </div>
          </div>
          <div className={"panel"}>
            <details id={"documentPanel"}>
              <summary>{"Local document library"}</summary>
              <p className={"muted tiny"}>{"Save multiple drafts, reopen, copy or convert. A linked conversion keeps its source and starts with a blank number. No documents are sent."}</p>
              <div className={"fields"}>
                <label className={"wide"}>{"Saved document"}
                  <select id={"savedDocument"}>
                    <option value={""}>{"Choose a saved document"}</option>
                  </select>
                </label>
                <div className={"libraryButtons wide"}>
                  <button id={"saveDocument"} type={"button"}>{"Save in document library"}</button>
                  <button id={"openDocument"} type={"button"}>{"Open selected"}</button>
                  <button id={"newDocument"} type={"button"}>{"New document"}</button>
                  <button id={"copyDocument"} type={"button"}>{"Independent copy"}</button>
                  <button id={"deleteDocument"} type={"button"}>{"Delete unlinked draft"}</button>
                </div>
                <label>{"Convert to"}
                  <select id={"convertTarget"}></select>
                </label>
                <div className={"libraryButtons"}>
                  <button id={"convertDocument"} type={"button"}>{"Create linked draft"}</button>
                </div>
              </div>
              <div className={"fields"}>
                <label className={"check wide"}>
                  <input id={"autoSave"} type={"checkbox"} />{" Automatically save valid changes to this saved draft (after 2 seconds)"}
                </label>
                <p id={"autoSaveStatus"} className={"tiny wide"} role={"status"}>{"Automatic saving is off."}</p>
                <label className={"wide"}>{"Version history"}
                  <select id={"historyVersion"}>
                    <option value={""}>{"Choose a previous revision"}</option>
                  </select>
                </label>
                <p id={"historySummary"} className={"tiny wide"}>{"No historical version selected."}</p>
                <div className={"libraryButtons wide"}>
                  <button id={"restoreRevision"} type={"button"}>{"Restore as new revision"}</button>
                </div>
              </div>
              <p className={"tiny"}>{"Up to 10 previous revisions, limited to 512 KiB per document. Older versions are discarded when the limit is reached. Automatic saving is optional and applies only to the currently open saved draft; wait for the saved confirmation before leaving."}</p>
              <p className={"tiny"}>{"Backup includes saved Quick Create and industry documents, retained history, tracker invoices and payment events, saved orders and deliveries, saved businesses, customers, services and the saved quick draft. Unsaved editor changes are not included. A successful import retains one pre-import recovery snapshot locally; download it before another import replaces it. Close old-version tabs before migration. Original legacy databases are retained. JSON is not encrypted; store it securely."}</p>
              <div className={"libraryButtons"}>
                <button id={"exportDocumentBackup"} type={"button"}>{"Export library backup"}</button>
                <button id={"importDocumentBackup"} type={"button"}>{"Import library backup"}</button>
              </div>
              <p id={"backupImportStatus"} className={"tiny"} role={"status"} tabIndex={-1} hidden></p>
              <div className={"libraryButtons"}>
                <details id={"workspacePrivacy"}>
                  <summary>{"Keep or clear data on this device"}</summary>
                  <p>{"Documents, tracker entries, shortcuts, saved drafts, and recovery snapshots live in this browser profile. Clearing site data can permanently erase them."}</p>
                  <ol>
                    <li>{"Save any open drafts you want to keep. Select "}
                      <strong>{"Export library backup"}</strong>{" above and check that the JSON file was saved somewhere private."}
                    </li>
                    <li>{"Close every open tab for this workspace. In your browser’s site-data settings, remove data for this exact workspace origin only: "}
                      <code id={"workspaceOrigin"}></code>{". Removing site data for the whole domain or clearing all browser data may erase unrelated sites."}
                    </li>
                    <li>{"Reopen this workspace to verify that its saved data is empty. Use the exported JSON only if you intentionally want to restore it."}</li>
                  </ol>
                  <p>{"This guide does not delete files or change browser settings."}</p>
                </details>
                <button id={"downloadPreImport"} type={"button"}>{"Download pre-import snapshot"}</button>
                <input id={"documentBackupFile"} type={"file"} accept={".json,application/json"} hidden />
              </div>
              <div id={"docQuotePanel"} hidden>
                <p className={"tiny"}>{"Record only a quote actually sent or accepted, declined or expired. Confirmation does not send a quote or record a payment. Issued contents are locked; create an independent copy for revised terms."}</p>
                <div className={"fields"}>
                  <label>{"Quote status action"}
                    <select id={"docQuoteTarget"}></select>
                  </label>
                  <label>{"Actual confirmation date"}
                    <input type={"date"} id={"docQuoteDate"} />
                  </label>
                  <label>{"Recorded by / confirming person"}
                    <input id={"docQuoteBy"} maxLength={160} />
                  </label>
                  <label>{"Evidence / reference"}
                    <input id={"docQuoteReference"} maxLength={500} />
                  </label>
                </div>
                <button type={"button"} id={"docQuoteConfirm"}>{"Record quote status"}</button>
                <p className={"tiny"} id={"docQuoteEvents"}></p>
              </div>
              <section id={"docWorkPanel"} hidden>
                <h3>{"Work order & approved changes"}</h3>
                <p className={"tiny"}>{"Optional work record from an accepted quote. Approved additions keep the original quote unchanged. The original discount, shipping and tax method apply to the combined invoice. No reductions, billing after completion or electronic signatures."}</p>
                <p id={"workInfo"} className={"tiny"}></p>
                <ul id={"workChanges"} className={"tiny"}></ul>
                <div id={"workStartFields"} className={"fields"}>
                  <label>{"Work / change number"}
                    <input id={"workNumber"} maxLength={64} />
                  </label>
                  <label id={"workAssigneeWrap"}>{"Assigned to"}
                    <input id={"workAssignee"} maxLength={160} />
                  </label>
                  <label className={"wide"}>{"Work / change scope"}
                    <textarea id={"workScope"} maxLength={2000} rows={2}></textarea>
                  </label>
                </div>
                <div id={"workChangeFields"} className={"fields"} hidden>
                  <label className={"wide"}>{"Additional item"}
                    <input id={"changeDescription"} maxLength={500} />
                  </label>
                  <label>{"Qty"}
                    <input id={"changeQty"} inputMode={"decimal"} />
                  </label>
                  <label>{"Unit price"}
                    <input id={"changeRate"} inputMode={"decimal"} />
                  </label>
                  <label>{"Tax %"}
                    <input id={"changeTax"} inputMode={"decimal"} />
                  </label>
                </div>
                <div id={"workEvidence"} className={"fields"}>
                  <label>{"Actual date"}
                    <input type={"date"} id={"workDate"} />
                  </label>
                  <label>{"Confirmed by"}
                    <input id={"workBy"} maxLength={160} />
                  </label>
                  <label className={"wide"}>{"Evidence / reference"}
                    <input id={"workReference"} maxLength={500} />
                  </label>
                </div>
                <div className={"libraryButtons"}>
                  <button type={"button"} id={"workStart"}>{"Create confirmed work order"}</button>
                  <button type={"button"} id={"workAddChange"} hidden>{"Record approved change"}</button>
                  <button type={"button"} id={"workComplete"} hidden>{"Confirm completion"}</button>
                  <button type={"button"} id={"workInvoice"} hidden>{"Create linked invoice draft"}</button>
                  <button type={"button"} id={"workExport"} hidden>{"Work order Word"}</button>
                  <select id={"workChangeExport"} aria-label={"Approved change"} hidden></select>
                  <button type={"button"} id={"workExportChange"} hidden>{"Change order Word"}</button>
                </div>
              </section>
              <details id={"noteProposal"} hidden>
                <summary>{"Draft a linked note correction"}</summary>
                <p id={"noteOrigin"} className={"tiny"}></p>
                <p className={"tiny"} id={"noteHelp"}>{"For review only. The issued invoice, its exports, payments, credits and balance stay unchanged. Download this unencrypted file separately before leaving. It is not saved in your workspace backup."}</p>
                <div className={"fields"}>
                  <label className={"wide"}>{"Proposed replacement note"}
                    <textarea id={"suggestedNote"} maxLength={5000} aria-describedby={"noteHelp"} autoComplete={"off"}></textarea>
                  </label>
                  <div className={"libraryButtons wide"}>
                    <button type={"button"} id={"downloadNote"}>{"Download note draft (JSON)"}</button>
                  </div>
                  <label className={"wide"}>{"Review a saved note draft"}
                    <input id={"openNote"} type={"file"} accept={".json,application/json"} />
                  </label>
                </div>
                <p id={"noteFeedback"} className={"tiny"} role={"status"} tabIndex={-1}></p>
              </details>
<section id="formalReplacementPanel" hidden aria-labelledby="formalReplacementTitle"><h3 id="formalReplacementTitle">Invoice replacement</h3>
<p id="formalReplacementInfo" className="tiny"></p><div id="formalReplacementStart" hidden>
<p className="tiny">Only for an ordinary invoice already voided without local transactions. The original remains read-only and the new draft starts without a number. Creating your first linked replacement enables version 5 on this device. Older app versions can no longer open this workspace. Export your library backup first if needed. Nothing is sent.</p>
<label className="check"><input id="replacementDraftAttest" type="checkbox" /> I confirm the original has no external payment, receipt, credit, offset or reconciliation.</label>
<button id="createReplacementDraft" type="button">Create linked replacement draft</button></div>
<button id="openReplacementRelation" type="button" hidden>Open linked invoice</button></section>
              <p id={"documentInfo"} className={"tiny"}></p>
              <p id={"documentStatus"} role={"status"}></p>
            </details>
          </div>
          <div className={"panel"}>
            <details id={"libraryPanel"}>
              <summary>{"Saved business details & services"}</summary>
              <p className={"muted tiny"}>{"Optional local shortcuts. Choose an entry to reuse it; nothing is saved automatically."}</p>
              <div className={"fields"}>
                <label>{"Saved business"}
                  <select id={"savedBusiness"}>
                    <option value={""}>{"Choose a business"}</option>
                  </select>
                </label>
                <label>{"Saved customer"}
                  <select id={"savedCustomer"}>
                    <option value={""}>{"Choose a customer"}</option>
                  </select>
                </label>
                <div className={"libraryButtons"}>
                  <button id={"saveBusiness"} type={"button"}>{"Save current business"}</button>
                  <button id={"useBusiness"} type={"button"}>{"Use selected"}</button>
                  <button id={"deleteBusiness"} type={"button"}>{"Remove selected"}</button>
                </div>
                <div className={"libraryButtons"}>
                  <button id={"saveCustomer"} type={"button"}>{"Save current customer"}</button>
                  <button id={"useCustomer"} type={"button"}>{"Use selected"}</button>
                  <button id={"deleteCustomer"} type={"button"}>{"Remove selected"}</button>
                </div>
                <label className={"wide"}>{"Saved service (current currency)"}
                  <select id={"savedService"}>
                    <option value={""}>{"Choose a service"}</option>
                  </select>
                </label>
                <div className={"libraryButtons wide"}>
                  <button id={"saveService"} type={"button"}>{"Save first line as service"}</button>
                  <button id={"useService"} type={"button"}>{"Add selected service"}</button>
                  <button id={"deleteService"} type={"button"}>{"Remove selected"}</button>
                </div>
              </div>
              <p id={"libraryStatus"} role={"status"}></p>
            </details>
          </div>
        </section>
        <section id={"preview"} aria-label={"Live preview"}>
          <div className={"previewhead"}>
            <h2>{"Document canvas"}</h2>
            <span>{"US Letter · PDF / Print"}</span>
          </div>
          <div className={"desk-canvas"}>
            <article id={"paper"} className={"paper classic"}>
              <div className={"paperhead"}>
                <div>
                  <img id={"pvLogo"} width={120} height={60} alt={"Business logo"} hidden />
                  <strong id={"pvBusiness"}>{"Your business"}</strong>
                  <p>{"Bill / quote to"}</p>
                  <span id={"pvCustomer"}>{"Customer name"}</span>
                </div>
                <div className={"right"}>
                  <h2 id={"pvKind"}>{"INVOICE"}</h2>
                  <span id={"pvNumber"}></span>
                  <p id={"pvDate"}></p>
                </div>
              </div>
              <p id={"pvExample"} className={"example"} hidden>{"EXAMPLE — NOT A REAL TRANSACTION"}</p>
              <table>
                <thead>
                  <tr>
                    <th>{"Description"}</th>
                    <th>{"Qty"}</th>
                    <th>{"Rate"}</th>
                    <th>{"Amount"}</th>
                  </tr>
                </thead>
                <tbody id={"pvItems"}></tbody>
              </table>
              <dl id={"totals"}></dl>
              <p id={"pvNotes"} className={"notes"}></p>
            </article>
          </div>
          <p className={"muted tiny"}>{"Styles apply to preview and print. Word and Excel snapshot exports preserve calculated values. Excel editable recalculates document discounts, tax and shipping within a limited numeric range (up to 4 decimal places for quantity and price; subtotal plus shipping up to 9,000,000 minor units, e.g. USD 90,000). Line discounts and other unsupported inputs use Excel snapshot (calculated values only)."}</p>
        </section>
      </div>
      <div className={"actions"}>
        <div className={"buttons"}>
          <button id={"issue"} type={"button"}>{"Add issued invoice to tracker"}</button>
          <button id={"restore"} type={"button"}>{"Restore"}</button>
          <button id={"clear"} type={"button"}>{"Delete draft"}</button>
          <button id={"docx"} type={"button"}>{"Word"}</button>
          <button id={"xlsx"} type={"button"}>{"Excel snapshot"}</button>
          <button id={"xlsxFormula"} type={"button"} title={"Editable formulas with allocated discount; numeric range limits apply"}>{"Excel editable"}</button>
          <button id={"documentZip"} type={"button"} title={"Contains this document in Word, Excel snapshot and PDF. Save privately."}>{"Download Word + Excel + PDF ZIP"}</button>
          <button id={"print"} type={"button"}>{"Print / Save PDF"}</button>
        </div>
      </div>
    </main>
<dialog id="formalReplacementReview" aria-labelledby="formalReplacementReviewTitle">
<h2 id="formalReplacementReviewTitle">Review replacement invoice</h2>
<p className="tiny">Nothing has been issued or sent. Confirm only after reviewing this saved replacement. The original and its number remain void and unchanged.</p>
<dl id="formalReplacementSummary"></dl>
<details><summary>Review line items and notes</summary><ol id="formalReplacementItems"></ol><p id="formalReplacementNotes"></p></details>
<label className="check"><input id="replacementIssueAttest" type="checkbox" /> I confirm again that the original has no external payment, receipt, credit, offset or reconciliation.</label>
<div className="libraryButtons"><button id="replacementCancel" type="button" autoFocus>Cancel</button><button id="replacementConfirm" type="button" disabled>Confirm and issue replacement</button></div>
</dialog>
  </>
}
