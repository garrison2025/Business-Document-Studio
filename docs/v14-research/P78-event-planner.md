# P78 / R78: reconcile an event milestone
Research date: 2026-12-19 UTC. Scope: English-US event planner invoice, noindex, no event platform account, payment collection, payment initiation, vendor settlement, or quotation automation. The user supplied keyword measurements in V14 are historical scope input, not a claim independently measured here.

## Independent evidence and editorial decisions
- [HoneyBook's own planner invoice](https://www.honeybook.com/templates/t/event-planner-invoice) demonstrates the task of a planner billing planning fees, service lines and terms to a client. Its separate online payment product is not a BDS requirement or feature.
- [Bonsai's own event invoicing guide](https://www.hellobonsai.com/invoice-template/event) gives concrete examples of stages, hours, keeping supplier costs separate and reviewing money already received against terms. The reader does not need proposed deposit percentages, contractual conditions or tax guidance to use this BDS editor. No source wording was copied.
- [AirLST's own event-management workflow](https://airlst.com/en/event-management-software/) separates proposed supplier orders, agreed costs and paid items identified by payment dates. P78 intentionally covers only what belongs on the planner's bill and holds a single payment the planner explicitly confirms. It does not implement supplier sourcing, vendor invoices or automated reconciliation.

## Q09: independent workflow and real user outcome
An event planner can bill an advance milestone before the event date. Identify the event, date and stage, then separate planning, paid-and-approved vendor costs claimed from the client, on-site hours and separately agreed changes. Keep the original vendor reference in the reimbursable line description; a direct client-to-supplier payment does not belong here. Don't create a negative charge or a price discount to apply client money. A real payment receives evidence, an explicit confirmation and a stable payment ID that links automatically once in the same transaction as explicitly confirmed invoice issuance. It reduces outstanding balance, not billed total; print and exports cannot create a new event. The editorial example is fictitious and cannot be loaded as a payment.

R78: USD 400 planning + USD 100 vendor cost = USD 500 pre-tax and gross. One confirmed USD 150 deposit leaves USD 350. Genuine file acceptance: event date (later than issue), phase, cost reference, categories, original total, deposit and outstanding all observable in the generated files. Browser and backup acceptance separately inspect original invoice and payment IDs.

## Q10: nearby-route distinction
- /quote-generator/: propose scope and price. The editable agreement may still change; no claim that any client payment or quote approval occurred. A planning invoice is not a quote, and collection does not change quotation status.
- /invoice/catering/: charges for food, staffing and delivery are from the caterer's business. A planner may reference a paid vendor cost on their own invoice, but does not issue that vendor invoice or pay that supplier.
- /invoice-generator/: use for ordinary itemized billing where the event date and planning stage are unnecessary. No invented equivalence to its unrelated payment or tax workflow.
- /invoice-tracker/: later confirmed transactions live there. The event PDF, Word and Excel export are fixed billing snapshots, not a live statement. Main's existing duplicate-manual-payment review stays unchanged; only canonical event deposit re-application is blocked.
