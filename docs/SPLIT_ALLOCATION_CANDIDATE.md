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

The candidate rejects legacy or unverified issued invoices for the root, alternate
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
- Validate native reserve/issue/discard and number uniqueness on the exact head;
  add void/cancellation, payment and refund handling, operation idempotency
  across restore, and draft creation date reconfirmation.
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
the stale creation refusal. The following candidate update adds direct split
issue and ledger linkage; a subsequent section adds unpaid void. Cancellation remains unimplemented.

## Candidate update: direct split issue and ledger indexes

This expands only the synthetic V7 experiment, not the existing app opener.
A candidate marker must identify split-v1 ledger mode, and native schema
verification requires a nonunique sourceRoot index, unique sourceDocumentId
index, and unique businessNumber compound index. Root lineage is preserved,
not replaced with a fabricated unique root. This is a proposal to validate
before any migration; V4/V5/V6 uniqueness and rollback logic remain unchanged.

The issue operation requires explicit confirmation and exact saved draft
revision/content. It changes reserved rows to issued in place, archives the
saved document, and inserts a real tracker ledger row in one transaction.
Exact confirmed retries return the verified already-issued record. All
subsequent operations revalidate each issued document and its matching tracker
row, canonical total and parties, root, quote revision and exact allocation.
Legacy, orphaned or inconsistent evidence, payments, refunds and
alternative workflows fail closed. Unpaid void is covered in the next section. Verified sibling issued ledgers do not
block discarding a separate never-issued draft. A real native uniqueness
conflict at ledger insertion must revert both document and allocation writes.
Native fixture adds two simultaneous issue calls, actual US$400 issued +
US$350 reserved + US$250 remaining, release, second US$600 issue, and
duplicate-number rollback. This is not final V15-06 production acceptance:
the archive, migration, old-client exclusion and actual UI are still blockers.

## Candidate update: unpaid split void

This remains a separate synthetic candidate following the unverified issue
candidate. The existing tracker void rule is reused: no transaction history
(payment, credit, refund) and valid date, operator and reason. Both exact
document revision and ledger revision plus explicit confirmation are required.
Dependent documents and cross-ledger deposit references block void. The
document stays an immutable issued snapshot with voidInfo (as in the existing
application), while the ledger becomes void and its original number remains
reserved by the unique index. The original allocation IDs and minor amounts
survive with state released; only that capacity becomes available. The void
confirmation business date and exact normalized evidence support idempotent
retry; differing requests and reissue of the voided document fail closed.

Subsequent reads verify each voided row against its original source snapshot
in isolation, not against current allocations that may have reused its freed
capacity; active drafts and issued rows still enforce the combined ceiling.
The fixture includes transaction history and dependent rejection, actual
abort following ledger put, two-tab repeat void, permanent number protection,
reuse of US$400 released capacity under a US$1,000 quote, and unchanged
fresh readback. Full V15-10 also requires explicit cancellation of unopened
authorized capacity; that cancellation operation and backup/restore remain
unimplemented. No existing app database schema or workflow is changed.

## Candidate update: cancellation of unallocated capacity

This is stacked on the still-unverified issue and void candidates; it is not
a deployed feature. A confirmed operation with a stable unique ID, exact
accepted quote revision, currency, line/shipping amounts in canonical minor
units, date, operator and reason may only cancel available (not issued,
reserved, or already canceled) capacity. It changes no invoice or monetary
ledger. The quote source remains immutable. Canceled allocation rows and a
separate workspace receipt are written atomically; an exact repeat is a
no-op, changed repeat and draft ID collisions fail closed. All later
transactions verify cancellation receipts and rows match (missing receipt,
missing row or different source/revision/currency blocks writes), and include
canceled amounts even with no active invoice. Shipping remains independent.
The future versioned backup must include both receipt and row evidence.

Synthetic unit tests cover V15-10 (issued 400 + canceled 200 = available 400;
void then available 800). The native fixture additionally races exact
cancellation, aborts after receipt add, rejects orphan evidence and reservation
overlap, and verifies exact 400 and 800 ceilings with real records. Native CI
on this exact candidate is pending, as are migration, restored operation
identity, canceled quantity, payable/credit history, multi-source and UI.

## Candidate update: restricted V7 archive preflight

`parseSplitEvidenceArchive` accepts only a bounded explicit version 7 direct split
quote evidence fragment, with separate documents, invoices, allocations,
cancellations and discards collections. It reuses the existing source, amount,
reservation, issued/void ledger and cancellation checks, rejects unknown links,
ID collisions and missing rows, and preserves parsed evidence without writes.
Five focused tests exercise round trips, malformed/cross-source evidence,
legacy refusal and issued/void capacity reuse; five existing cancellation tests
also passed locally. No full workspace, migration, export/restore, authenticity
or completeness proof: a whole omitted cancellation receipt and its rows (or an
omitted discard) cannot be detected by structural checks alone. A consistent
read transaction and versioned full archive manifest, verification before any
write, confirmed atomic restore and old-client exclusion remain mandatory.
No application opener, production schema or existing export is changed.

## Candidate update: consistent readonly split evidence snapshot

`readSplitEvidenceArchive` reads documents, invoices, allocation rows and
workspace receipt keys/values in one native readonly transaction, validates
marker/indexes and exact receipt keys, waits for successful transaction
completion, rejects unsupported JSON data and oversized collections rather
than truncating, then preflights the exact serialized result. It deliberately
refuses mixed workspaces, unknown workspace records and additional stores;
this is only an isolated split-graph evidence export, not a full backup.
Three new controlled transaction tests plus ten previous focused tests passed
locally. Native fixture adds concurrent discard/export (both possible complete
snapshots), exact receipt and row readback, unknown workspace record and missing
receipt refusal, and forced readonly abort. Native execution of this new fixture
is pending: local browser binaries are not available. Existing production
opener, schema, export and restore remain untouched. A full versioned workspace
manifest, compatible migration, confirmed atomic restore and old-client
exclusion are still required; structural checks cannot authenticate edited files.

## Candidate update: checksum and collection manifest for split evidence

An explicitly versioned `bds-split-evidence-bundle` (version 1 envelope over
version 7 evidence) retains exact serialized UTF-8 payload, SHA-256, byte count
and five collection counts. It rejects malformed envelopes, unsupported versions,
non-well-formed Unicode, oversized payloads, missing/checksum-mismatched evidence,
incorrect counts and invalid embedded graphs. `readSplitEvidenceBundle` uses a
single consistent readonly snapshot and hashes outside that transaction. Five new
focused tests plus thirteen earlier tests passed locally; native fixture adds a
real browser read, checksum verification and refusal when an entire cancellation
receipt and its allocations are removed while retaining the original manifest.
This is corruption detection relative to the original manifest, not authentication,
encryption or proof of completeness against a maliciously recomputed manifest.
Still isolated only: no full workspace archive, restore, migration, application
opener, production export or deployment changes. Native CI remains required.

## Candidate update: confirmed atomic restore into an isolated empty graph

`restoreSplitEvidenceBundle` requires explicit confirmation of the reviewed
SHA-256, verifies manifest and graph before opening a transaction, requires
an already existing compatible four-store V7 database containing only the
activation marker, checks exact store key paths and indexes, then adds all
records and receipts in one native readwrite transaction. All emptiness checks
share the write lock. It never opens/upgrades databases or clears/replaces data;
completion is reported only after transaction completion. Any error aborts the
whole operation. Repeated or competing restore into the same target must fail
without overwriting existing data. Five additional controlled transaction tests
plus eighteen previous focused tests passed locally. Native fixture adds a
marker-only target in an isolated test origin, real two-tab restore race, forced
abort after allocation add success, fresh readback of marker-only state, retry,
and exact manifest/graph roundtrip. Actual native proof remains pending. This
is neither a full workspace restore nor production activation, migration or
proof of old-client exclusion. No production opener, data, routes or deployment
changes; no real user records used.

## Candidate update: no-create V7 opener and predecessor generation fence

The new `openExistingSplitEvidenceWorkspace` is limited to explicit synthetic
names, catalog-confirmed existing V7 databases, pinned version opens, exact
four-store schemas/indexes and activation marker checked readonly. It aborts any
unexpected upgrade or recreation after a stale catalog, refuses missing/older/
newer databases, and closes on version change. No production opener is changed.
Three new controlled opener tests plus 23 previous focused tests passed locally.
The native fixture uses only a fresh loopback browser context: valid and missing
V7 candidate opens, real cross-tab delete between catalog and open (no durable
recreation), and the unchanged actual V6 recovery-compatible opener on its fixed
workspace name within that synthetic origin. A synthetic V6-to-V7 version
change must close the V6 connection, refuse its later writes and reopening, and
leave an original sentinel unchanged; pinned V4 open must fail VersionError.
This extends prior immutable predecessor readback evidence, not a migration
implementation or proof that every historical client is safe. Unversioned old
clients or a separate old database copy require explicit consideration. Full
workspace migration, backup reconciliation and activation are still blocked.
Native execution of these new cases remains pending; no real data or deployment.

## Candidate update: legacy-preservation baseline and reconciliation

New pure `auditLegacyRecoveryForMigration` uses the unchanged complete R51
legacy recovery validator and existing ledger/receipt/credit projections.
It records all five store counts, currency-separated issued financial summary,
void/payment/refund/credit/reversal counts, per-invoice projection, exact
receipt/credit identities and draft versus issued deposit evidence (no second
count of a deposit represented in the issued ledger). The comparator validates
both complete legacy-format snapshots at the same business date and compares
every original key and value, including workspace settings and event metadata;
only record order, object property order and capture date may differ. This is
an exact preservation check, not a V7 parser, migration, or approval decision.
Future V7 readback must produce a verified complete legacy-preservation view;
no reference, payment, or allocation may be invented or silently discarded.
Five focused tests cover multi-currency precision, refunds, credit reversals,
voids, original receipt IDs, draft versus issued deposits and equal-total but
changed record rejection. 31 focused local tests in the staged candidate passed.
Full exact-head CI and complete V7 migration/restore remain pending. No real
workspace data read, no production schema, opener, route or deployment changes.

## Candidate update: migration PNG integrity verification

The new migration-only reconciliation gate verifies decoded PNG scanlines using the existing bounded brand pixel validator, before either baseline or readback is accepted. It checks current document and revision-history logos, quick draft, pre-import recovery point, current and previous company brand profiles. Exact duplicate image bytes are verified once per snapshot, serially. Six valid/damaged synthetic cases demonstrate the legacy structural validator can accept a correct PNG container with an invalid scanline filter; the stricter migration gate rejects it even when both snapshots match. Eight focused local tests passed. Existing predecessor recovery, production UI and schema are unchanged. Full V7 preservation, actual migration and exact-head CI remain pending.

## Candidate update: inactive V7 native preservation view

The isolated pre-activation readback accepts only explicitly named synthetic V7 fixtures with exactly the five legacy stores and a sixth empty allocation store. It checks store key paths, reads every row with native cursors in one completed readonly transaction, rejects unknown workspace keys (including an activation marker), bounds collections and serialized size without truncation, then strictly formats the original-generation legacy recovery view and compares every record and financial projection against the verified predecessor snapshot. No DB opening/creation, migration, activation, allocation inference or schema/index conversion is implemented. Two new controlled transaction tests and eight preceding tests passed locally (10/10); controlled tests reject missing store, allocated row, changed library, non-JSON value, activation marker, aborted/incomplete read and actual app database name. Native fixture seeds a fictional V6 workspace, adds only an empty store in a native V7 upgrade, uses fresh tab readback, rejects changed settings and unexpected allocation, forces a real readonly abort and verifies successful retry. Fixture inputs independently pass the actual validator locally; script syntax passed, native execution pending CI. No production changes.

## Candidate update: exclusive V6-to-inactive-V7 upgrade rehearsal

This prototype requires an explicitly confirmed verified V6 snapshot and a synthetic-only named database. It checks the catalog and actual old version, validates the exact predecessor store key paths and existing index definitions, reads all original records with bounded cursors under the native exclusive version-change transaction, and compares the complete lossless snapshot synchronously against the reviewed file before adding only the empty allocation store. A stale backup, wrong index, unexpected generation or blocked-late open aborts before changing the schema. Success requires the native version commit followed by complete pre-activation readback. If readback fails after commit, it reports the committed inactive version, not a rollback claim. No original index is relaxed; no split operation is active. 12/12 focused local tests passed (two new controlled request cases plus preceding ten); script syntax passed. Updated native fixture writes changed theme after review, expects V6 with unchanged five stores/data after refusal, then retries with the exact original data and checks all original index flags and empty allocation store. Native execution awaits sequential CI. No real workspace migration, activation, sourceRoot/index changes, production opener, UI or deployment changes.

## Candidate update: legacy root eligibility inventory (no inferred allocations)

The pure migration report classifies every original workflow root and tracks standalone ledger IDs separately, including detached tracker roots. Only an isolated accepted stable-row quote, with no sibling/issued/draft invoice, ledger, work order, deposit, alternate workflow or expired review, exposes exact source-authorized minor units using the existing cancellation capacity engine. This is capacity review only: no reserved, issued or canceled allocation is generated and activationApproved is always false. All other roots are preservation-only with deterministic reasons and original record IDs. 15/15 focused local tests passed; three new cases include valid accepted vs unstable/expired/unaccepted, actual linked draft and issued tracker, detached tracker, valid open work order and contractor deposit. Existing data is untouched and no user-facing feature is activated.

The inactive V7 upgrade rehearsal retains V6 indexes on purpose and is not a deployable intermediate database. IndexedDB schema/index modifications require a versionchange transaction; the real migration must design the final schema transition from the verified predecessor (or explicitly use a later generation), and cannot add/relax indexes in a same-version activation. Do not promote any rehearsal database to production or infer missing legacy allocation evidence. Full mixed-workspace verification, final schema/activation, backup/restore and UI remain blocked pending design and native CI.
