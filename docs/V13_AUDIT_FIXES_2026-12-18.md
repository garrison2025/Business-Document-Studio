# V13 audit repair candidate — 2026-12-18

Base: main 00d9d6a4e95fff609805d8a880409a8b955a5c0b.
This candidate consolidates the code changes from PRs 36–38 and adds audit repairs.
Do not merge overlapping PRs independently.

## Implemented
- Versioned workspace backup and atomic formal replacement workflow; reject unsupported attachment data before normalization rather than silently dropping it.
- Reverse markup calculator when selling price is known.
- Stable optional line identity survives reorder, backup and spreadsheet formula export; old documents retain their original positional ordering when no identities are present. Generic and industry editors add move/duplicate controls.
- Optional business/customer address, phone and email in generic editor, preview and document exports.
- Reusable party contact shortcuts with backup round-trip, removal of stale contact fields when switching parties. Row action undo/redo (cleared when manually editing a row); searchable workspace style gallery.
- Twelve selectable visual styles, preview/PDF/Word palette updates.
- Public About, Privacy, Terms and Contact links/pages; truthful preview status, grammar and directory spacing improvements.
- Schema 6 for extended data, schema 7 only for approved work reductions; old backup versions remain readable. No advertising, API, server-side storage or new indexable pages enabled.
- Build-time relative module resolution validation.
- Explicit transaction-protected automatic numbering and draft save across generic/industry editors, covering existing histories and issued/void invoices.
- Script-free public industry + format filtering, with links only to actual generated downloads and an empty-result message.

- Approved generic work order quantity/rate reductions against original accepted quote lines, with immutable quote, sequential approval evidence, tax/discount recalculation, prior/revised totals on change export, linked invoice and schema 7 backup validation. Reductions that invalidate existing discount terms are rejected.

- Local draft attachments in generic and industry editors: PNG/JPEG/WebP re-encoded to PNG up to 1600 px, PDF original bytes downloadable only; max 1 MB/file, 3 MB/document, 5 files, SHA-256 integrity and per-document deduplication. Backup schema 8 includes record-level attachments; existing versions remain readable, tampered/nested attachment data rejected. No files uploaded, included in issued output, or copied to derived documents. Issued/locked records cannot edit attachments. PDF checks are format/signature checks, not malware scanning.
- Old cached document-store builds no longer prevent editor loading when the numbering API is missing; a reload message is shown when invoking new functionality.

- Raster input preflight guards all uploaded logos and attachments: exact PNG/JPEG/WebP format, 8192px edge and 24 MP ceiling before browser decode, animated PNG/WebP rejected; a secondary post-decode guard covers orientation changes. The legacy branding dimensions and attachment output cap are unchanged.

- Prevent confirmed contractor deposits from being entered as ordinary payments on another invoice (before and after issue), including incoming backup merges against existing deposits or ordinary payments. Checks use normalized reference, business and currency, under one read/write transaction for the affected stores. Ordinary non-deposit shared remittances are still supported; old complete backups remain exportable/recoverable, so historical reference collisions are not silently modified.

- Construction progress correction: a voided successor no longer blocks a corrected next period or a reverse-order void of its predecessor. At most one non-void successor is allowed; dates, carried gross/retention, immutable issued history and tracker links are validated. Older backup readers reject this expanded historical graph safely; use the latest workspace for restore. Voided industry records now show their actual status in the library and editor.

- Representative search sample review: cash receipt now requires purpose and offers direct A4/Letter printable PDF; delivery note adds unsigned receiver fields, A4/Letter printable PDFs and manual XLSX. All four PDFs independently opened, text/bounds and one-page layout verified; new/updated Word and Excel downloads opened with LibreOffice. All 70 public route mappings continue to be non-indexable. Search evidence preserved in V13_SEARCH_INTENT_SAMPLES_2026-12-18.json; not a full localized Google top-ten or traffic verification.

- Standalone credit memo now offers amount-only and itemized modes, with exact invoice-engine discount/tax calculation, tax-inclusive or exclusive pricing, and a remaining-credit limit based on the user-entered original amount and prior credits. Editing invalidates explicit confirmation. Public credit-note route adds blank itemized DOCX and manual XLSX. These files rendered as one page each in LibreOffice; this workflow does not reconcile original invoice lines or write credits into the tracker. Added regressions for itemized totals and mode switching; fixed cash receipt browser test to reconfirm after editing purpose (expected safety behavior).

- Tracker transaction confirmation is cleared when amount/date/method/reference/reason/original event changes, when refreshing, when invoice revisions change, and on every submission attempt. Switching invoice clears transaction and void fields; void edits clear their own confirmation. Refund/reversal selection is explicit if multiple original transactions exist. Normalization trims legacy reference whitespace in duplicate credit checks; new credits still require number and reason. Browser regression covers edited amounts, no unintended payment, cross-invoice changes, and changed void reasons.

- Linked item credit calculation and tracker integration: immutable original line price, tax basis and original allocated line/document discounts; cumulative quantity rounding to exact original net and tax, including JPY/KWD and fractional quantities; rejects excessive/duplicate quantities, void/draft/progress invoices. Shipping excluded from item credits. Replay rejects tampered amounts, mixed manual/itemized credits and partial/non-LIFO linked credit reversals. Original/source validation and credit ledger append occur in one IndexedDB transaction, with revision protection. New workspace DB version 9 blocks old writers; full library backup schema 9 is required when linked credits exist, preserving older schemas otherwise. Tracker-only JSON refuses linked history. Tracker UI supports quantities, calculated read-only amounts, remaining quantities, history and document exports. Browser smoke run 50234552239 passed linked partial credit, exceeded quantity, XLSX, full reversal and backup. Added schema-9 fresh-browser restoration, repeat credit, and two-tab stale revision regression. Versioned database/read APIs now refuse mixed pre-v9 cached callers; tracker-only import requires compatible parser. Fresh-browser restore, repeated credit, two-tab stale revision, and cache gates passed run 50235146753 (all 26 steps).

- Second representative-search batch: receipt maker, rent receipt template, sales receipt template and invoicing templates. Added direct two printable sales PDFs and manual XLSX, logical totals below items, and optional unsigned rent signature for blank and generated files. PDF descriptions now match actual receipt fields. PDF Letter/A4 files rendered and checked for one page and in-bounds text; XLSX package validated as manual. Native Office rendering of changed files remains outstanding. Eight fresh web result samples, 36 routes without historical or new samples; no index approval.

## Evidence
Local node tests: 313 passed. Site preview builds 70 public and 70 workspace tool routes.
Latest route/SEO checks: 70/70 public and workspace routes, 186 download links; 57 built modules and 172 resolved local imports in both clean builds. All public routes remain non-indexable.
Prior candidate (8b3de3c) passed the full GitHub CI including browser matrix, performance, Office package structure and PDF form round-trip. The new work reduction candidate requires its own CI.

## Remaining release gates
- Attachment interaction passed in hosted Chromium smoke test for candidate 0d52e17 (run 50228119064); rerun with raster safety and verify native devices. Local Chromium runtime unavailable.
- Industry-specific work order workflow beyond Quick Create quotes, if required. Existing manual drafts may still use arbitrary numbers; invoice issuance enforces uniqueness, auto-number allocation is transaction-protected.
- Microsoft Office and native-device visual/interaction validation remain; actual LibreOffice rendering verified all 81 static Word/Excel downloads (74 DOCX, 7 XLSX). The tracker initially split into 8 pages, including blank pages. New A3 landscape width-fit and repeated header renders it as two pages with all column labels, while preserving the formulas and 100 editable rows. Optional repeatable gate: python scripts/audit-office-render.py (soffice + PyMuPDF).
- Live US localized full SERP validation and final canonical/sitemap/indexability review. Eight new web-search samples logged separately from historical 26; 36 routes lack either kind of sample. No indexing changes.
- Advertising isolation design and release validation; do not enable ads in a sensitive local-document workspace.
- Confirm final production origin and deploy only after the applicable gates pass.
