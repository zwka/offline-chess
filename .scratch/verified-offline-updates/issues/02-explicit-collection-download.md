# 02: Download the first Verified Collection Snapshot explicitly

What to build: Players explicitly install a full Puzzle Collection, watch its download and verification, and generate offline from a complete immutable local release independently of the Suite build.

Blocked by: None (independent draft frontier).
Status: resolved
Approval: project owner approved local implementation; Slack waived. No publication authorized.
Spec: ../spec.md — decisions 1, 3, and 5

- [x] Define a same-origin release descriptor with immutable identity, collection/schema compatibility, source metadata, actual expected byte size, and digest using established implementations.
- [x] Show first-download size, temporary storage needs, and later automatic mobile-data refresh before explicit confirmation. Entering a Tool, opening details, Generate, and HEAD requests cannot silently bypass consent.
- [x] Keep sample generation available when the full collection is absent; Generate may route to the shared explicit-download confirmation.
- [x] Stream into separate collection-owned staging storage with bounded memory, observable download/verifying states, size/digest/format checks, and an atomic active-release commit.
- [x] Generator reads only complete compatible snapshots and pins the chosen release for in-flight generation. Existing generated Puzzle Sets remain unchanged.
- [x] Candidate failure or cancellation leaves any active snapshot intact; a restart never promotes incomplete staging. Removing a collection separately confirms removal and clears its refresh eligibility.
- [x] Browser tests use tiny releases for initial consent/cancellation, same-size corruption, malformed descriptors, incompatible releases, offline generation, Suite-build independence, and crash-safe commit.

## Comments

### Approved local implementation

project owner approved local execution; historical draft notes no longer block it. Delivered immutable release descriptors, explicit first-download disclosure/confirmation, no HEAD/Generate warming, sample fallback without a controller, independently staged Blob chunks, Web Crypto chunk integrity/streaming format verification, atomic promotion and pinned generation.

Status remains in-progress pending the full malformed/incompatible/crash/commit-failure/removal matrix and explicit acceptance of the documented chunk-integrity boundary (whole-payload identity is build-computed, not rehashed monolithically in-browser). See [implementation record](../implementation.md).

Draft only. Persistence/quota preflight and automatic refresh are added by later slices; this slice must already handle actual storage failures without corruption.

## Answer

Local criteria delivered. `verified-collections` covers release/size-bound consent, sample/offline use, malformed/incompatible metadata, equal-size corruption, failed atomic promotion, pinned immutable reads, removal/reconsent and concurrent installs. The trusted ordered standard SHA-256 chunk expectations are the documented bounded-memory integrity boundary; a monolithic browser hash is neither claimed nor required for those actual-byte checks. Earlier open-matrix notes are superseded by the continuation/final evidence in [implementation.md](../implementation.md).
