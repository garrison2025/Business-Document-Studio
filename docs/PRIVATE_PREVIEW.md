# Private editor development preview
Run `npm test`, then `npm run build:preview`, then serve dist/private-preview over local HTTP. Native HTML/ES-module vertical slice, not final Astro/React integration. No production deployment. Use fictional data for testing. Invoice, estimate and quote only. Live preview, explicit single-draft IndexedDB save/restore/delete, three preview/print styles, theme switch, responsive tabs, basic local DOCX/XLSX snapshots. Excel numeric snapshots are NOT recalculating templates. PDF uses browser Print / Save PDF, not a dedicated PDF engine. Office layouts do not mirror the preview styles yet. Sample mode prevents button-based export and save; its printed preview remains marked example. No third-party scripts. All 70 routes still unimplemented/non-indexable pending full requirements. Visual approval, full browser/Office tests, all other types, ledger, full database, dedicated PDF, and SEO remain outstanding.

V0.3: separate editable XLSX export supports per-line quantity/price, tax, shipping and inclusive/exclusive calculations with currency rounding for zero document discount. Allocated discount cases retain snapshot export only. Exact engine cached total is preserved; formulas must be verified in Excel/Sheets. No guarantee Excel floating-point arithmetic exactly matches every boundary. No private data in network requests by app code. Browser and Office checks remain release gates.


V0.4: standalone selectable-text PDF download, repeated page headers, wrapping, letter/A4 engine support (UI letter only), validated xref offsets. ASCII only; unsupported characters explicitly fail and users can use browser print. Standard non-embedded Courier fonts, no form fields or logo, no final template fidelity. Visual renderer and real browser evidence still required. This is an incremental implementation, not the final PDF acceptance.


V0.5: issued invoice tracker with one IndexedDB record per invoice, unique normalized business/number, revision-safe ledger writes, confirmed payment/credit/refund/reversal, currency-separated summary, search/filter, linked receipt print view and JSON export (restore not yet implemented). No automatic sends or payment processing. Not the final full customer/catalog database, ledger import or downloadable formula tracker. Browser verification required. 

V0.6 tracker JSON import: 10 MB, version 1, replay verified ledger, canonical identity keys, conflict rejects entire atomic add-only import. No overwrite, no full workspace recovery yet. Browser tests include duplicate, malformed and valid merge.

V0.6 also adds an optional local shortcut library for business/customer names and services (description, price, tax, currency), with explicit save/use/delete, no auto overwrite, no sample saving. Not a full customer/address/logo database. Tracker backup does not yet include these shortcuts or draft records. Full workspace backup remains a release gate.


V0.7: dedicated operational document preview, purchase order and proforma exact money and role semantics, delivery note exact partial dispatch and confirmation, basic Word and print. No issuance/payment automation. No persistent PO-to-delivery history yet; prior quantity is user-entered and validated for this document only. No final route implementation or indexing. Browser checks cover all three kinds and over-delivery.

V0.8 adds standalone payment, cash, rent, sales receipts and credit notes, confirmed past/current transactions, exact currency amounts, cash change, period-specific rent balance, paid sales validation and credit cap checks. Standalone documents are not saved to the ledger and cannot verify the user's underlying transaction. Prior credits and outstanding rent are user supplied. Basic Word and print; dedicated PDF, persistence, full template exports and SEO routes remain pending. Browser tests added for all five variants.


V0.9: initial private industry workbench for 21 approved route variants across 10 industries. Individual fields and charge categories; roof material waste-adjusted area, construction progress/retainage. Basic Word and print; draft only. Conversion, persistent industry details, all public routes, full specialized calculations (including visit/area derived charging), complete exports and release gates remain outstanding. No approved scope removed.


V0.10: 34 industry profiles cover all 49 approved invoice/estimate/quote route variants in the private workbench. Optional quantity sources include rooms, area, visits, hours, guest count, mileage, room-nights and asset-days. Hotel uses check-out minus check-in; rental billable days remain explicitly user-specified. User enters rates and applicable taxes; no local tax or legal policy is inferred. Individual public pages, industry persistence/conversion, full template/export fidelity, full browser coverage and SEO release gates remain open.


V0.11: three standalone development-only calculator routes (invoice totals and balances, calendar-day payment terms, markup/margin). Use the existing exact decimal engine. No third-party data or ledger mutation. noindex retained. Format tools, templates, public SEO content and production gates remain outstanding.


V0.11 also unifies operational, settlement and industry Word exports (real table and repeatable header) and adds Excel snapshot exports for those workbenches. It uses existing validated preview row data; Excel numeric item values are explicit, identifiers and text are literal. No formulas in these new snapshots. Dedicated PDF and Office application compatibility, original template family, five format-specific pages and full route/keyword deployment remain pending.


V0.12 adds original template gallery (12 approved names), five format-specific development routes, blank downloads and fictional previews. Word and browser print have selected design variation; Excel and direct PDF use a shared functional layout, not 12 styled variants. Google formats are importable DOCX/XLSX, not native Google documents. Formula template excludes allocated discounts. Direct PDF is printable ASCII, not fillable, and uses nonembedded fonts. Individual format compatibility and final visual review remain outstanding. noindex remains in force.


V0.13: separate public and private preview build directories, 70 frozen page paths plus homepage. Public pages provide route-specific guidance and link to the private tool at an explicitly configured separate origin. Private entry pages select only an allowlisted static preset. No document data in URLs. All pages remain noindex; no sitemap or production host yet. Local dev public server port 4173, private 4174. Route metadata preserves primary intent; secondary keyword coverage is NOT claimed. Static content is an initial scaffold; downloads, SEO content, individual browser acceptance and actual deployment/isolation tests remain release gates. Do not deploy the two directories on one origin with third-party scripts.


V0.14: ten high-priority pages gain route-specific instructions, FAQ, fictional samples and actual blank DOCX downloads on the public preview. No private data or public JS. Itemized fictional totals are computed by the shared engine. The keyword metrics and full commercial keyword map remain outside the public repo. This is intent-oriented content, not proof of all 387 candidate keywords or ranking. Word compatibility, professional exports, conversion and other release gates remain open; all previews stay noindex.

V0.15: editable invoice/estimate/quote XLSX supports document discount allocations using integer minor units and largest remainder with row-order ties. Formula input range is deliberately limited: 4 decimal places for quantity/price, 6 for tax/adjustments, 9,000,000 minor units subtotal plus shipping, and 900,000,000,000,000 maximum scaled quantity/price product. Out-of-range exports fall back to the existing snapshot; out-of-range spreadsheet edits return an error. Individual line discounts/custom IDs and row insertion are not supported in this workbook. Exact cached totals are checked against the browser engine; actual recalculation in Excel and Google Sheets remains a release gate. No new runtime dependencies.
