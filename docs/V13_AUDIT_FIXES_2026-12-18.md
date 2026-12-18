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

## Evidence
Local node tests: 291 passed. Site preview builds 70 public and 70 workspace tool routes.
Prior route/keyword/static SEO checks: 917 mappings, 176 download paths; 52 built modules and 150 resolved local imports in each clean build.
Prior candidate (8b3de3c) passed the full GitHub CI including browser matrix, performance, Office package structure and PDF form round-trip. The new work reduction candidate requires its own CI.

## Remaining release gates
- Full attachment storage/round-trip (safe rejection is not attachment support).
- Industry-specific work order workflow beyond Quick Create quotes, if required. Existing manual drafts may still use arbitrary numbers; invoice issuance enforces uniqueness, auto-number allocation is transaction-protected.
- Native Office and browser/device visual/interaction coverage including export pagination and all styles.
- Live search-intent/SERP validation and final canonical/sitemap/indexability review.
- Advertising isolation design and release validation; do not enable ads in a sensitive local-document workspace.
- Confirm final production origin and deploy only after the applicable gates pass.
