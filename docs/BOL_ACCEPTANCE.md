# P84 · Straight bill of lading

Reviewed 2026-12-23 against V15 §24.4 and R84. The [Straight BOL field reference](https://www.df-alliance.com/download/Resources/FreightTemplates/bill_of_lading.pdf) informed the distinction between handling units, packages and freight terms. The editor, examples and document layouts are original. The editor requires an explicit freight choice and leaves signatures blank. It does not issue a carrier authorization, post a payment, classify hazardous goods or file customs paperwork.

The editor counts packaging separately and sums integer thousandths within each weight unit. Enter a mixed pallet once and describe enclosed boxes in the description. The two modes represent unit weight and whole-line weight. The XLSX formulas use only the rows provided, with six writable cargo rows in the blank form. Use the editor to create a longer sheet.

Local revisions use a separate IndexedDB database, bds-freight. Use the shipment backup control for the open shipment and all its saved revisions. The accounting workspace backup excludes freight. Restoring a shipment appends a new ID. A user who clears browser storage needs the exported JSON.

Regression coverage lives in test/bol.test.mjs and scripts/browser-route-smoke.mjs. The latter checks public downloads, keyboard input, local versions and restore. Windows desktop Excel, carrier acceptance and search indexing are outside these automated checks.
