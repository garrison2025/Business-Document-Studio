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

## Evidence
Local node tests: 299 passed. Site preview builds 70 public and 70 workspace tool routes.
Prior route/keyword/static SEO checks: 917 mappings, 176 download paths; 52 built modules and 150 resolved local imports in each clean build.
Prior candidate (8b3de3c) passed the full GitHub CI including browser matrix, performance, Office package structure and PDF form round-trip. The new work reduction candidate requires its own CI.

## Remaining release gates
- Attachment interaction passed in hosted Chromium smoke test for candidate 0d52e17 (run 50228119064); rerun with raster safety and verify native devices. Local Chromium runtime unavailable.
- Industry-specific work order workflow beyond Quick Create quotes, if required. Existing manual drafts may still use arbitrary numbers; invoice issuance enforces uniqueness, auto-number allocation is transaction-protected.
- Microsoft Office and native-device visual/interaction validation remain; actual LibreOffice rendering verified all 81 static Word/Excel downloads (74 DOCX, 7 XLSX). The tracker initially split into 8 pages, including blank pages. New A3 landscape width-fit and repeated header renders it as two pages with all column labels, while preserving the formulas and 100 editable rows. Optional repeatable gate: python scripts/audit-office-render.py (soffice + PyMuPDF).
- Live search-intent/SERP validation and final canonical/sitemap/indexability review.
- Advertising isolation design and release validation; do not enable ads in a sensitive local-document workspace.
- Confirm final production origin and deploy only after the applicable gates pass.
