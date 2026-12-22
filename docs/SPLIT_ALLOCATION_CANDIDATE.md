# V15 split invoice — isolated transaction candidate

Not a releasable feature. The V7 label is a candidate generation for native
fixture validation, not a deployed schema or permission to migrate the user's
workspace. The existing V4/V5/V6 opening, marker, archive and rollback paths
remain untouched.

## What this candidate can prove

The read/write transaction spans documents, invoices, quoteAllocations and
workspace. It reads the source, current drafts, ledger and reservations before
explicitly deriving the requested minor units from saved quote/draft snapshots.
Version, exact source revision, draft revision, activation marker, currency,
stable origin and existing reservation consistency are checked before writes.
The new draft and replacement reservation records are written in one native
transaction; a failure in any request must abort both. Stored amounts are
canonical decimal minor-unit strings, not JSON-incompatible BigInts. Shipping
uses a separate allocation namespace.

The candidate rejects any issued/legacy-linked invoice for the root, alternate
workflow, inconsistent/orphaned reservation or missing V7 marker. No existing
application code invokes it. No existing storage opener can activate it.
The test script uses a fresh fictional loopback database and two independent
tabs, a fresh readback tab, a native unique-index failure, the exact amount
boundary, stale revision and legacy/marker rejection.

## Mandatory release gates (not yet satisfied)

- Review the generation/index change and retain the exact proven V6 rollback
  entry; explicitly confirm backup and compatible old-client exclusion.
- Choose and validate a canonical versioned allocation archive, deterministic
  operation IDs, bounded validation, conflict/merge rules, and restore/rollback
  of a whole related graph. Prove old backups can never silently acquire
  invented allocations.
- Migrate only evidenced links and preserve old balances, receipts and issued
  snapshots. Any ambiguous legacy root stays read-only or blocked.
- Add native atomic issue/void/discard, cancellation ledger, number uniqueness,
  operation idempotency, and draft creation date reconfirmation. The experimental
  reserve-only adapter deliberately cannot handle a previously issued invoice.
- Wire the real UI only once these storage and backup invariants pass. Complete
  V15-06/07/08/09/10/11/12/13/14 incl. multi-source, work-order shared origin,
  quantity, deposit and shipping rules; none may be declared complete on the
  basis of this fixture.
- Repeat native tests on the exact candidate and hosted isolated preview before
  any production promotion. Do not remove the current single-invoice constraints
  in the existing database to make this fixture pass.

## Candidate update: atomic draft discard

Discard shares the reserve transaction's source/revision, marker, legacy and
reservation-graph validation. Existing downstream-document and ledger checks
are retained. Reservation removals, an exact durable discard receipt in the
workspace store, and document deletion are one transaction. Exact repeated
discard is a no-op; a delayed create using that draft ID is rejected. A new ID
can reserve the released amount. The receipt must be included in the future
versioned archive and restore validation; ordinary V6 backup is not extended.
The native fixture additionally forces a real transaction abort after a delete
request succeeds, races a same-revision edit and discard from two tabs, verifies
dependent protection and fresh readback, reuses the released 100 USD and checks
the stale creation refusal. Issue, void, cancellation and ledger linkage are
still not implemented; an issued invoice continues to block this candidate.
