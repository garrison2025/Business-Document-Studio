# Business Document Studio

**A static site with browser-local document tools. Search indexing is disabled.**

Browser-local business document tools for small businesses, contractors and freelancers. The V15 build contains 84 public tools and directories with matching workspace routes. See [index review](docs/INDEX_REVIEW.md) for release evidence. Public pages must have real original resources and distinct search intent; the private workspace must not load ads, telemetry, remote fonts or other third-party scripts. No paid business API, cloud database, online payment processing or recurring backend jobs.

## Release gate

- Implement the entire approved scope before launch; no placeholder pages or fabricated financial documents.
- Use exact decimal calculations, auditable payment/credit records, local storage with validated backup and recovery, real PDF/DOCX/XLSX downloads, and responsive accessible UI.
- Keep real business data isolated from third-party scripts. No personal document information in URLs, telemetry or external requests. Deploy the single site only after its no-tracking and local-storage checks pass.
- Obtain visual design approval and verify desktop/mobile browser behavior, file compatibility, accessibility, calculations, SEO/GEO, search intent and canonical URLs. Unverified pages remain noindex and excluded from sitemap.
- Do not purchase a domain, enable ads, or claim launch readiness based solely on the planning document. Full commercial keyword research is retained outside this public repository.

## Diagnostics only: legacy two-origin preview preflight (not the Pages build)

Do not use these commands or output directories for the single Pages project
below. For two-origin test previews only, run `npm run build:hosted-preview` with both
`BDS_PUBLIC_PREVIEW_ORIGIN` and `BDS_PRIVATE_PREVIEW_ORIGIN` set to the exact,
distinct HTTPS origins selected for the two preview hosts. The normal local
`npm run build:site-preview` keeps its localhost defaults. To check artifacts
already built, run `node scripts/hosted-preview-preflight.mjs` with those same
variables; it rejects stale localhost private links, absent route files, or
missing noindex protection. Never upload a default localhost build.
The two output directories (`dist/public-preview`, `dist/private-preview`) are
for separate hosts. This only validates local output; it creates no Cloudflare
projects, sets no DNS, and does not verify any hosted HTTP response.

## Deploy as one Cloudflare Pages site

Set the build command to `npm run build` and the output directory to
`dist/site`. This is the deployable static site. The development preview
outputs remain for local regression tests only. In the deployable site, the root serves public
tool pages and downloads, and `/workspace/` contains the browser-local tools.
The approved route inventory is 70 public tool/directory URLs with 70 matched
workspace URLs, excluding the homepage and support pages.
Verify locally with `node scripts/browser-single-preview.mjs` after Chromium is
available to Playwright. This package keeps every page `noindex` and creates no
Cloudflare project, paid resource, or deployment.

The public and workspace paths share one browser origin. A path is not a
security boundary for IndexedDB or scripts. Do not enable any analytics,
advertising, third-party scripts, hosted fonts, or Cloudflare features that
inject scripts on this origin, including public pages. Keep workspace data
local; do not put it in URLs, submit it, or attach it to network requests.
The response rules prohibit connections to any endpoint from the client-side
code. After deployment, verify the actual HTTPS headers, the private route
and local-only workflow, and absence of scripts injected by the host. If
moving from a different origin, use the existing backup export/import; the
browser does not move IndexedDB across origins.

### Deployment and rollback checks

On the actual HTTPS deployment, open a public tool and follow its
**Open in workspace** link. Verify both pages return 200 and an invalid
workspace path returns 404, and that HTML and workspace scripts retain
`X-Robots-Tag: noindex, nofollow` and the intended CSP (`connect-src 'none'`).
Check that workspace HTML and its entry scripts are from the same deployment.
These scripts use stable URLs: do not override their cache policy with a rule
that serves stale HTML or JavaScript as immutable. Inspect live response
headers and asset bytes, not only the settings shown in the dashboard.

Before an upgrade, rollback, origin change or browser-data reset, export the
local Document Library JSON, verify it restores in an isolated browser
profile, and keep that original file. A deploy or rollback does not roll back
IndexedDB. Use a version that supports the backup schema; clearing browser
site data as a cache fix can also erase the only copy of local records. On the
same origin, use a version check and reload without deleting site data.
