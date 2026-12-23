# P84 — Bill of Lading Generator
Status: researched editorial draft; not independently reviewed or publication-ready.
Date: 2026-12-20. Scope: approved V14 §24.4, R84, BOL01–06.

## Intent and research
A shipping clerk has a pickup planned and needs to communicate who is shipping, who will receive the freight, which carrier is involved, how many handling units to count, and what the freight weighs. The action is creating a user-filled road freight record, not producing an invoice or an official carrier number.

Sources consulted for field taxonomy, not design or legal language:
- Old Dominion Freight Line, [How to fill out the OD BOL](https://www.odfl.com/us/en/resources/freight-knowledge/how-to-fill-out-the-od-bol.html): party information, shipment particulars and freight terms. Carrier-specific fields must not automatically become mandatory in a generic tool.
- Old Dominion's rules tariff: consulted as supplementary evidence for commodity description, package quantity/type and weight. No tariff or legal clauses are reproduced.

No competitor form, logo, or terms are copied. All scenario names and figures below are fictional. The page must not imply any carrier has approved the output. The plan provides keyword evidence, but this record does not claim new keyword metrics or ranking verification.

## Original page draft
### Build a road freight manifest before pickup
Start with who will hand the shipment over and who should receive it. Enter your own shipment reference and BOL number, then record the carrier you expect to handle it. Use the address fields to distinguish locations with similar company names. Confirm any additional fields your chosen carrier requests before shipment.

### Count the handling units, not just the products
If a pickup contains four hardware cartons and three fixture cartons, record two cargo lines. Enter the package type as box and choose the per-unit weight basis. Four cartons at 50 lb and three at 30 lb produce seven boxes and 290 lb. If a warehouse instead gives the entire row's weight, choose line total: entering 200 lb for the first four boxes should not multiply it by four again.

A box is not a pallet. When a shipment has a pallet and loose boxes, retain separate package counts. If a row is measured in kilograms and another in pounds, keep separate weight totals until an explicit conversion is chosen. Never treat a combined number without a unit as a shipment weight.

### Before handing the document over
- Compare the package count to the freight that will actually be collected.
- Make sure each weight has both a basis (per package or line total) and a unit.
- Verify the receiving address and shipment reference with your own shipping records.
- Select prepaid or collect to record the agreed freight terms; neither choice creates a payment receipt in this tool.
- Leave signature lines blank for the appropriate person, or enter information you have authorization to enter. The generator does not authenticate signatures or issue a carrier number.

### When to use a different tool
A freight invoice is for charges and payment details. A delivery note focuses on what was dispatched or delivered. A commercial invoice describes goods for a commercial transaction and may be used for customs documentation. Here the priority is the freight being handed over for transport; do not assume this generic road freight document replaces a carrier's requested paperwork, an ocean transport document, or customs records.

## Proposed evidence and review checkpoints
- R84: 7 boxes / 290 lb; no payment side effect.
- Second scenario: 4 boxes at 50 lb per unit and 3 pallets with a combined weight of 12.345 kg; output 4 boxes, 3 pallets, 200 lb and 12.345 kg separately.
- Actual selectable PDF, Word and Excel exports, including long cargo list and editing/recalculation.
- Outstanding: independent human/factual review of original text, carrier requirements limitations, actual native office software verification, current public-route browser evidence, final canonical policy, and final independent review. Candidate landing, direct files, internal links, editor history and unified backup have been built; the canonical remains deliberately absent pending index approval. None are claimed passed by this draft.

## Reusable editorial policy (not reusable page copy)
An independent record for each URL must capture primary intent, reference sources, concrete original user task, independently computed example, tool-specific validation, limitations, and content review status. Shared UI components and privacy/accessibility controls are appropriate; paragraph schemas, examples, and interchangeable keyword articles are not. No page should be marked publication-ready based only on route existence or a similarity score.
