# V13 release-gate audit
Baseline: user-approved V13 / V2.2 plan, sections 03–05, 09–11, 13–18. Scope stays 69 tools + one template directory + three merged presets, 917 candidate keywords. Source metrics and full keyword research remain outside this public repository. This is a gap ledger, not production acceptance.

## G08: assembled Stationer performance lab

The CI performance check now serves `npm run build`'s `dist/site` on loopback with the generated Pages response headers. The old separately built public/private previews are still used by their own regression tests, not as a stand-in for the deployed UI. The lab samples all 71 public entries (homepage plus 70 routes) and ten representative `/workspace/` entries in cold 390px Chromium, with 4× CPU slowdown and a 1.6 Mbps simulated downlink. It feeds back 50 real invoice rows and checks that editing a line recalculates the total.

The lab fails on missing measurements or Stationer markup, runtime/resource errors, and public initial JS above 100 KiB estimated gzip. It reports single-run LCP and CLS against the V13 target values separately, without treating these noisy samples as a timing pass/fail for the release. The 50-line synchronous input-handler durations are not INP. No public traffic, real users, CDN latency, ads, or p75 field Core Web Vitals are represented. Eager export modules are itemized per route; the Quick Create editor still requests PDF/Office export modules on initial load, so on-demand exports are not accepted by this change.

The first local run against main `68367c5` (Chromium 141.0.7390.37, 81 routes) had no hard failures. The homepage had the only lab target observation (LCP 2.572s, CLS 0.07813). The public template directory had the largest initial public JS (76,780 B gzip). The invoice editor loaded 242,224 B initial JS gzip; `pdf-font-data.mjs` alone was 148,916 B gzip. The template workspace loaded 3,199 B initial JS gzip and did not request those export assets initially. These are single-run baseline observations, not a release acceptance.

Reproduce with `npm run build` and `node scripts/performance-lab.mjs` after installing the repository CI's Playwright/Chromium version. The evidence artifact is `artifacts/browser/performance-lab.json`.

## Current development evidence — d7c24d3

[Development preview CI 49725915254](https://github.com/garrison2025/Business-Document-Studio/actions/runs/49725915254) passed on `development/v2-2` at `d7c24d35e80b7164f618a78ed201ff83d4295fae` (draft [PR #1](https://github.com/garrison2025/Business-Document-Studio/pull/1)). It covers unit tests, preview builds, routing and SEO preflight, browser smoke and engine matrix, lab performance, Office package structure, and PDF round-trip. [CI 49725217918](https://github.com/garrison2025/Business-Document-Studio/actions/runs/49725217918) verifies the preceding XLSX register/PDF-manifest revision. The following is development evidence, not a release decision.

| Gate | Verified in development | Still open / not claimed |
|---|---|---|
| G01–G02 Amounts/workflows | Industry line discounts, draft autosave/history, and linked progress invoice carry-forward. Synthetic Chromium tests covered exact amounts, duplicate successors, stale revisions, and rollback. | Broad formal amendments, unrestricted amendment/void handling, and all industry/work-order branches have not been accepted. |
| G03 Storage | JSON backs up documents, invoices, operations, shortcuts and quick drafts. Real Chromium verified restore preflight and atomic rollback on induced quota failure, separate blocked-storage handling, two-tab migration, and original legacy data retention. Local guidance candidate uses a downloaded backup and user-controlled exact-origin browser clearing; a separate synthetic Chromium test cleared both legacy databases and the recovery snapshot, preserved a different origin, detected no reimport, and restored the file. | The guidance is not an in-app bulk purge or approval to clear anyone's data; browser-specific native clearing and full assets/settings backup are not completely accepted. |
| G04 Files | Preview browser downloads and PDF/OOXML verification, including 36 structured PDFs. Local Writer/Calc independently opened and rendered representative exports, all 12 blank Word designs, and 12 long sample variants; editable formula templates recalculated in Calc. Development supports document ZIP exports, validated logos in supported formats and local tracker CSV / single-sheet values-only XLSX mapping. | No native Microsoft Word/Excel or Google Docs/Sheets edit/recalculate/print acceptance (see [OFFICE_ACCEPTANCE.md](OFFICE_ACCEPTANCE.md)). No claim of all format/design/asset combinations, generic XLSX or ZIP import, or transaction backups via spreadsheet. |
| G05–G06 Browser and isolation | CI Chromium/Firefox/WebKit preview matrix; local mobile Chromium workflows and synthetic backup recovery. Local two-origin exercise verified private data, separate IndexedDB, no third-party requests, and noindex. | Playwright WebKit is not Safari. Real Edge/Safari/iOS and comprehensive accessibility are not accepted. Actual production dual-origin hosting, response headers and isolation must be independently tested. |
| G07–G09 Search, performance, UI | Preview routing/SEO technical checks and lab performance succeeded. Static preview remains non-indexable. | Live SERP verification and semantic review, formal UI sign-off and field performance remain open. No production canonical, sitemap, or indexing activation approved. |
| G10 Release | Draft preview only. | No production deployment, index enablement, ads, or claim of release readiness. |

## Historical V0.26 checkpoint

The following table records the original checkpoint; use the current-evidence section above for status.

| Gate | Evidence to date | Outstanding / release blocker |
|---|---|---|
| G01 Amounts | Exact integer engine; reference fixtures; invoice and ledger tests | Line discount support exists in engine but is not exposed consistently in editors/export; deposit transfer and cross-period progress workflow incomplete. |
| G02 Workflow | V0.24 CI 49502883309 passed; V0.25 CI 49503320493 pending final result at audit start | Verify V0.25 browser and full regression; generic work orders only; positive changes only; formal amendments and industry history gaps. |
| G03 Storage | Revision checks; combined documents, invoices and operations backups | Separate party/service shortcut database and quick draft excluded; no full assets/settings backup; quota/migration/clear-data and complete recovery tests. |
| G04 Files | PDF pagination, embedded Western European fonts, four blank form/print variants; DOCX/XLSX package tests | Actual Word/Excel/Docs/Sheets editing and print; full 12-design format coverage; logos, Unicode; CSV mapping and ZIP export. |
| G05 Accessibility | Chromium desktop and 390px route checks | 320/360/430px, Edge/Firefox/Safari, keyboard, zoom, focus, touch, contrast. |
| G06 Security | Separate preview build roots, CSP, no public inputs/scripts; local route tests | Real deployed isolated origins, production response headers and private sentinel network/IndexedDB isolation; unsafe import, assets and dependency audit. |
| G07 SEO/GEO | 70 route pairs, noindex, unique titles and internal links | 917 candidate mappings verified against content and intent; 43 unsampled function pages + directory; 14 conditional index pages; support pages, canonical/sitemap/robots/404/OG and structured data as applicable. |
| G08 Performance | Static public pages, no client JS | Real LCP/CLS, interaction response, private JS budget; field INP after release. |
| G09 UI | Development layouts and some screenshots | Approved desktop/mobile visual design, navigation, editor/preview switch, theme, typography and content review. |
| G10 Release | Preview only; main unchanged; no ads | All approved scope gates, production browser tests, free hosting quotas, canonical redirects, GSC, ad policy, actual isolation and deployment. |

## Immediate public content work
V0.26 extends original 10 enriched pages to 16 (all 11 core document pages, three industry invoices, two directory/format pages). Each enriched page gets a blank DOCX, clearly fictional example, steps, FAQ and relevant internal links. PDF-specific page separately has four blank PDF files. Remaining 54 pages do not yet have the same enriched content tier; some have existing format-specific or calculator features. Do not infer commercial keyword coverage from routing or word counts.

## Release policy
No new SEO paths, languages or paid runtime dependencies. No recommendation to purchase a domain, deploy production, enable ads or indexing while P0/P1 approved requirements are unresolved. Work in development branch; retain unknown/not tested as open. Real office software and actual SERP evidence must not be replaced by simulated checks. Explicit design choices and limitations are documented in PRIVATE_PREVIEW.md.

V0.27 content update: 38 enriched pages including 22 additional industry routes. The 22 paths are an approved subset; other pages remain open, and page-level SERP, exact keyword coverage, real document applications and release gates are not closed by content generation alone.

V0.28 content update: 62 enriched routes (49 industry, 11 core, 2 template). The remaining eight routes require task-appropriate content, not generic Word files. Browser/download regression and keyword/intent verification remain separate gates.

V0.29 content update: 62 document/template routes and eight format/calculator/tracker routes cover all 70 paths. Additional direct downloads: twelve styled DOCX files, two instances of the shared fixed USD formula XLSX. This is content presence and artifact generation, not complete keyword coverage or application compatibility.

V0.30: identified format-specific intent gaps from all 917 original candidates. Ten PDF routes and four manual Excel routes addressed in code. Invoice tracker formula workbook, file compatibility and all semantic/SERP evidence remain open. V0.29 browser download failure is not a pass; final CI evidence required.

V0.31: P70 formula tracker direct download implemented, not full CSV/XLSX import/export or Office application acceptance. V0.30 failure retained; require fresh full CI. All 20 structured PDFs now included in independent renderer test.

V0.32: P09/P10 receipt intent review and new printable templates, example arithmetic, early download links, 360px receipt public route checks. Both still need representative US SERP verification; restaurant/itemized receipt intent relies on existing sales receipt, electronic delivery means manual file sharing. Exact keyword rankings and mixed intent are not verified. V0.31 complete CI passed.

V0.33: P04/P05/P08 core content and format gaps addressed in code, with unchanged 70-route scope. Source V13 representative SERP sample for P08 is not a row in its 40-candidate table; preserve 917 frozen candidates, no additional volume. Niche service intent and pre-issue deposits remain open; Office recalculation and browser/PDF regression required.

V0.34: five focused industry pages use existing production engine and add original V13 reference checks R19/R22/R23/R28. R25 pre-issue deposit transfer and merged subcontractor/window-cleaning presets still open; construction conditional index not authorized. Three representative SERPs missing for auto repair, cleaning, electrical. Two historical samples do not establish current US results.

V0.35: R25 contractor deposit path and three merged preset starting layouts implemented in code; full standalone advance payment lifecycle, pre-issue refunds/transfers, photography deposit scenarios, detailed structured preset fields and browser/actual exports remain open. No new routes.

V0.36: G03 existing persisted data coverage expanded to five stores in one database, migration and schema-3 restore. Pending fresh real-browser migration, conflict/rollback, quota and cross-tab tests; legacy copies retained. Future logo/asset storage, full data clearing, 100MB/split export, explicit replacement restore and ZIP remain open. Current 10MB bound retained pending device tests.

V0.37: generic Quick Create line discounts, canonical calculation and snapshot exports implemented. Industry and operations editor discounts, editable formula workbook line discounts, stable persistent row IDs on reorder, real Office and complete Chromium regression remain open. V0.36 run 49511800025 failed before migration due to navigating to robots.txt download; test seed uses inert same-origin HTML now.

V0.38: G05/G09 shared typography, containers, static navigation and four-width route tests implemented; manual screenshot inspection, zoom/contrast/touch and Firefox/Safari/Edge still open. G03/G02 and line-discount browser tests passed at V0.37 core smoke step; full route/PDF regression remains separate until final CI.

V0.39: V0.38 full CI 49512883307 passed (564 viewport checks), artifact screenshots actually reviewed. V0.39 targeted visual refinements and mobile menu/format-anchor checks pending fresh CI. Formal UI approval, WCAG contrast audit, browser matrix and true Office checks remain open.

V0.40: P12 directory and P16 completed fictional PDF examples address identified format/directory intent. Reproducible offline keyword audit accepts private V13 Markdown; exact text, format presence, semantic and current SERP columns remain separate. The script needs the private source to execute; CI does not assert 917 rows without that source. No canonical/sitemap activation or index approvals.

V0.41: public page evidence export and planned internal-link contract implemented; audit with original source must verify actual 70-page links and 917 rows. Open Graph title/description only, not domain-dependent metadata. Production canonical, index/sitemap, live SERP and semantic assessment remain open.

V0.42: P43/P49/P51/P68 functional/content intent fixes submitted; unit and browser regression required. Google application import/recalculation, 44 missing representative samples (including directory), and full semantic review remain open. No formal release approval.

V0.43: G07 static preview preflight, breadcrumbs, public/private 404 files and local HTTP status checks added. Current Google guidance distinguishes crawl disallow from noindex. No canonical/sitemap or actual production crawlability approval; 26 historical samples, 44 missing including directory. Public search product-purpose checks are not Semrush US desktop top-ten samples. All route approvals remain false; conditional pages require individual review. G10 remains blocked.

V0.44: G04 partial independent file evidence; V0.43 actual Office packages checked and two representative DOCX files rendered in LibreOffice Writer, two actual XLSX imported into independent calculation engine. Filled DOCX style discrepancy fixed in code, three dynamic designs only. New OOXML audit and fresh browser tests pending. X14 real Word/Excel/Google Docs/Sheets edit/recalculate/print acceptance, X13 complete 12 styles and large documents/assets remain open. See OFFICE_ACCEPTANCE.md.

V0.45: V0.44 Office package audit 92/92 passed, three dynamic DOCX render fixtures independently checked. G05 representative engine matrix and contrast improvements submitted, pending actual CI. Real Edge/Safari, zoom, manual accessibility and comprehensive cross-engine functionality still open. G08 lab performance still pending.

V0.46: G08 cold-context throttled Chromium lab audit added for all public entries and seven representative private routes. LCP <=2500ms, CLS <=0.1 and public gzip JS <=100KiB checked; CSS/JS sizes and 50-row synchronous input handler recorded. Single sample, not field INP, no production CDN or ads. Pending CI evidence; no release approval.

V0.47: V0.46 CI 49685767023 failed only reported performance threshold on private /invoice-templates/ (CLS 0.33281, LCP 388ms, JS gzip 166210 bytes). Initial gallery, classic preview and format-specific actions now build-time HTML; export modules loaded on click. No threshold change. Fresh CI required; Office/PDF steps skipped in failed run.

## Stationer public usability and commercial readiness (2026-12-19)

The assembled site includes a local, keyboard-accessible directory filter over the
existing 70 tools, five factual support pages outside the SEO scope, better industry
descriptions derived from real preset fields and charges, and more specific amount
input errors. No calculation, ledger, export or storage schema changed.

Run `npm run build && node scripts/release-readiness.mjs` to inspect each generated
public/private route pair and the actual linked downloadable files. The report
separates generated artifacts from full implementation/intent/production acceptance.
The 70 route approval flags remain false by design until the remaining release gates
are demonstrated. No live sitemap is emitted and no canonical host is presumed.

### Search publication sequence (not enabled by this change)
1. Confirm the production HTTPS domain and permanent redirect policy, then review
   each intended page against a current US desktop SERP, its original content,
   downloads and functional behavior. Record evidence per route; individually
   approve the 14 conditional routes only after their intent gate passes.
2. Generate self-referential canonical and og:url for the approved host and include
   only accepted public routes in the sitemap. Apply both HTML and HTTP robots
   rules consistently. Keep every workspace route, 404, and unaccepted public route
   noindex. Crawl and inspect actual status/headers before submitting the sitemap.
3. The current single origin must remain free of analytics, advertising and other
   third-party scripts. For ads, first deploy a separate HTTPS workspace origin
   using the existing two-origin build as a starting point, preserve restrictive
   private CSP, and adapt the shared Stationer shell/links without passing any
   document data across origins. Validate import/export of a synthetic backup and
   test network calls, origin isolation, all private entry links and response
   headers. Existing real users must export and verify backups before an origin
   change. Only after evidence of isolation and approval may the public origin
   receive a reviewed ad integration; do not place ads on the private origin.
4. Verify real Microsoft Word/Excel and Google Docs/Sheets compatibility and live
   browser/field performance rather than treating package structure or lab metrics
   as complete release acceptance.

## Optional Quick Create party details and spreadsheet presentation
Added document-scoped business/customer addresses and contacts and purchase-order/reference
to Quick Create invoice, estimate and quote. Old saved documents omit empty optional fields
and require no migration. Present values survive draft, revision, conversion and history,
and are included in live preview, print, PDF, Word and both XLSX exports. Name-only
shortcuts clear the prior party details when changing parties; the payment tracker still
stores names and amounts, not the full document, so save the full document in its library.
No new routes, backend, external calls or indexing change. Styled spreadsheet cells use
explicit currency precision and retain the existing formula coordinates and exact caches.
Desktop Office and native visual acceptance of the revised files remain open; do not
promote indexing or commercial release on the basis of automated tests alone.
