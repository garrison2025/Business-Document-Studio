# P82 local evidence – US Spanish invoice template directory

Base: exact BDS main #87 5bd29c2086840c6545c7979b45ec3c3755d5ab26. This package adds only P82 files and is not connected to the repository's shared route builder. No remote branch, deployment, domain, index request, Google upload or real user data.

Source:
- src/public/p82-es/catalog.mjs: the exact scope, two separately written businesses, confirmed BDS math, PDFs, OOXML outputs, and static Spanish page.
- prototypes/p82-es/build.mjs, p82.css, p82.js, previews/*.webp: standalone protected build and 2 original invoice snapshots generated from the real Carta example PDFs.
- prototypes/p82-es/browser-test.mjs, audit.py, print-audit.py, regenerate-previews.py: independent evidence scripts. Rebuild and retest using the commands below.

```sh
node prototypes/p82-es/build.mjs
BDS_PLAYWRIGHT_RESOLVE_FROM=/absolute/path/to/existing/test/package.json BDS_CHROMIUM=/absolute/path/to/chromium node prototypes/p82-es/browser-test.mjs
python3 prototypes/p82-es/audit.py
```

For real LibreOffice roundtrip, convert all four respective .docx and .xlsx to PDF using separate output directories witness/office/docx and witness/office/xlsx to avoid identical basename collisions. Run the read-only archive audit, then open its synthetic witness/prueba-cambio-cantidad.xlsx with a disposable LibreOffice profile that explicitly uses Calc's "Always recalculate" on Excel import. This input changes B8 3→4 and intentionally preserves original total cache 64.92 until real Calc evaluation. Save using Calc Office Open XML in a distinct output folder. Run `python3 prototypes/p82-es/audit.py witness/office/hard-recalc/prueba-cambio-cantidad.xlsx`. Never change the production workbook or system/profile defaults. `python3 prototypes/p82-es/print-audit.py` reads all 16 printed PDFs and renders the layout contact sheet. All artifacts are synthetic.

Scope: actual files and two original industry templates, not a claim that all 12 English styles or the 81 English pages are localized. No names/count of additional Spanish template variants appears in the controlling V15.1 P82 section. Remaining for P82's full acceptance: integrate the validated P81 editing entry with real same-origin local handling (no personal or transaction URL data), shared private/public route plan and integration CI, paired reciprocal canonical/hreflang only under approved release/index policy, and currently untested native Microsoft/Google/physical device. No placeholder English-only editor CTA was added. Use existing project navigator and index gate during integration, not this isolated shell wholesale.
