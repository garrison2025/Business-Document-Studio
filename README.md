# Business Document Studio

**Status: development only — not ready for production or indexing.**

Browser-local business document tools for small businesses, contractors and freelancers. The approved V2.2 engineering scope comprises 69 functional pages plus one template directory. Public pages must have real original resources and distinct search intent; the private workspace must not load ads, telemetry, remote fonts or other third-party scripts. No paid business API, cloud database, online payment processing or recurring backend jobs.

## Release gate

- Implement the entire approved scope before launch; no placeholder pages or fabricated financial documents.
- Use exact decimal calculations, auditable payment/credit records, local storage with validated backup and recovery, real PDF/DOCX/XLSX downloads, and responsive accessible UI.
- Keep real business data isolated from third-party scripts. No personal document information in URLs, telemetry or external requests. Do not deploy either origin until the isolation architecture is verified.
- Obtain visual design approval and verify desktop/mobile browser behavior, file compatibility, accessibility, calculations, SEO/GEO, search intent and canonical URLs. Unverified pages remain noindex and excluded from sitemap.
- Do not purchase a domain, enable ads, or claim launch readiness based solely on the planning document. Full commercial keyword research is retained outside this public repository.

The repository is initialized for engineering work; the website is not yet implemented.

## Hosted preview preflight (no deploy)

For hosted previews only, run `npm run build:hosted-preview` with both
`BDS_PUBLIC_PREVIEW_ORIGIN` and `BDS_PRIVATE_PREVIEW_ORIGIN` set to the exact,
distinct HTTPS origins selected for the two preview hosts. The normal local
`npm run build:site-preview` keeps its localhost defaults. To check artifacts
already built, run `node scripts/hosted-preview-preflight.mjs` with those same
variables; it rejects stale localhost private links, absent route files, or
missing noindex protection. Never upload a default localhost build.
The two output directories (`dist/public-preview`, `dist/private-preview`) are
for separate hosts. This only validates local output; it creates no Cloudflare
projects, sets no DNS, and does not verify any hosted HTTP response.
