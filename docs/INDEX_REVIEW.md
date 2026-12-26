# Public page review

The preview contains 84 public tools and their 84 private counterparts. The home and workspace landing pages bring the live audit to 170 HTML responses. The current approval list is empty. Preserve the noindex response header on this host.

## Build evidence

After npm run build, run node scripts/audit-deployed-pages.mjs for local checks and add --live for read-only verification against the preview. Read artifacts/release/page-review.json outside the public output. Each record includes its primary intent, visible heading, title, description, terms needing editorial review, and download paths. The original 917 candidate rows describe the first 70 pages only. Preserve the separate industry and US Spanish research and freight evidence for the other 14. Unique strings alone cannot establish independent search intent.

## Current editorial decisions

| IDs | What to check when reviewing search results |
| --- | --- |
| P04, P05 | A maker or generator should open the interactive editor. Keep the task separate from a file download. |
| P12, P13, P17 | Directory, calculating XLSX, and editable Word designs have different outputs. Singular, plural and invoicing variants stay on their existing pages. Legacy XLS is unavailable. |
| P23, P29, P63 | Verify the industry sample and blank form side by side. Construction needs progress billing, freelance needs the billing period, graphic design needs quote scope. |
| P48 | Videographer and videography describe the same billing task. Retain one URL. |
| P69 | Keep mark up and markup under one calculator. Check margin and markup independently. |
| P81–P84 | Reconcile the individual research notes with contemporary results before promotion. Test Spanish inputs and exports and freight package totals. |

## Release planning

An approval entry in docs/index-approval.json requires id, path, reviewedOn, evidence (a docs/page-research/ file containing the ID and path), intentAccepted, contentAccepted and browserAccepted. Provide distinct approved HTTPS origins under publicOrigin and workspaceOrigin. Run node scripts/plan-index.mjs to generate a review package in artifacts/release/index-plan. The package only includes explicitly approved public routes. Language links require both counterparts. Never deploy the evidence directory.

Production rollout still requires review of live headers, workspace data migration and rollback, advertising isolation, and native Office evidence. The planner has no deployment capability.
