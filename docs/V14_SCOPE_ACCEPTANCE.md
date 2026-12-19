# V14 candidate scope alignment — 2026-12-20

Baseline: user-approved V14 / V2.3 §24 and §27. Original P01–P70 routes remain unchanged; all pages remain noindex and no third-party scripts or new origins are enabled.

## Candidate implementation

P71–P80 add ten industry invoice paths, paired workspace routes, existing exact-decimal calculation and history/backup engine, field/category-specific configuration, distinct fictional task examples, and original blank PDF (A4/Letter), DOCX and manual XLSX downloads. The searchable template directory is regenerated from actual built assets. R71–R80 calculation and backup scenarios are covered in `test/v14-industry.test.mjs`. P78 also uses the existing atomic confirmed deposit workflow; the $500 invoice less one $150 confirmed payment yields $350 outstanding. P75 validates package count and weight consistency; mixed goods classification and origin are presently entered as explicit line descriptions, not independently structured item fields.

These are candidate drafts, not commercial acceptance: independent Q09/Q10 factual/semantic research and review, filled downloadable sample files, per-industry formula XLSX, graphic previews, native office compatibility, full browser matrix and live deployment evidence remain required. No external sources or market metrics were fabricated. The V14 test fixtures use only synthetic data and independently specified totals.

## Remaining release gates

- P81–P83: complete Spanish workflows and native localized files (not simply translated landing pages).
- P84: isolated cargo model, R84 calculation and validated PDF/DOCX/formula XLSX candidate exporters implemented; original research and draft at `docs/page-research/P84-bill-of-lading.md`. Candidate paired route built at `/bill-of-lading-generator/` and `/workspace/bill-of-lading-generator/` (noindex); independent freight landing content, six real blank/example PDF/DOCX/XLSX downloads, original actual PDF preview and searchable template catalog entry. The earlier standalone workspace alias remains available. Shared IndexedDB workspace transaction stores a separate freight library, with incomplete draft persistence, 10 revisions, conflict detection, separate JSON backup/merge and new-document copies. Compact preview/PDF/Word density preserves fields. Default debounced local autosave preserves mid-transaction edits, pauses on conflicts and keeps explicit manual save available. General workspace backup v5 includes freight drafts/history with atomic conflict preflight and pre-import recovery; versions 1–4 remain readable. Prior candidate revision `2ea4fa2563cc9e6a7f10fcf73a819196823621a7`, CI run 50551476337, passed the Chromium BOL harness including mobile widths and offline exports; candidate revision `777a0d416178583fb313aa8f9204ffd29e22f327` CI run 50552046668 passed the updated BOL harness, full single-preview, route smoke and browser matrix, including autosave and unified backup. New landing/download revision requires its own CI. Outstanding: independent editorial review, native Office edit/recalculation/print, current-revision browser acceptance and final release. Not counted as a completed route or financial invoice.
- P75: structured per-goods customs inputs and real Word editing acceptance.
- P71–P80: full Q/GROW and R scenario evidence, including browser and file tests, and actual independent editorial review.
- P01–P70: inherit only still-valid, revision-specific evidence; all outstanding acceptance remains open.
- No index/ads/domain changes until per-page quality, search intent and security gates pass. No public rollout of partial V14 scope requested by this candidate.

`scripts/release-readiness.mjs` now records 84 approved core routes even when only 81 are built; missing routes cannot disappear from the report. Generated route pairs are not passed functional or commercial acceptance. This document is a candidate ledger, not proof of production deployment.
