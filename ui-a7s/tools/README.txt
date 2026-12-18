Build dependencies are development-only. Node 24 / pnpm 10.34.5; from ui-a7s run:
  pnpm install --frozen-lockfile
  pnpm run generate
Generated fragments come from native TanStack Start file routes. Only the template library
hydrates React. No browser router, server bundle, deploy helper, analytics or sample
backend is shipped. The main project's npm run build assembles the verified static
fragments with the legacy production routes, original workspace engine and CSP.

The index includes generated files only. When the template directory changes, from the repo root:
  npm run build:site-preview
  node scripts/library-search-index.mjs --write dist/public-preview dist/private-preview
Then run pnpm run generate in ui-a7s, and commit the index and its rebuilt UI outputs together.
npm run build checks the final site's routes, downloads and generated index for parity.
