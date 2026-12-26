# 03: Adopt legacy collection caches without data loss

What to build: Returning players retain recognized legacy collection bytes through a Suite upgrade and adopt a fully verified compatible release without an unnecessary second download.

Blocked by: 01 — atomic Suite cleanup/activation; 02 — independent verified collection installation.
Status: resolved
Approval: project owner approved local implementation; Slack waived. No publication authorized.
Spec: ../spec.md — decisions 1 and 4

- [x] Discover only known Suite legacy cache identities and full-collection resources; never mistake sample content or arbitrary stale cache matches for installed full content.
- [x] Match manifest, actual size, digest, and compatibility against an authoritative release identity, including offline adoption when that identity is already locally available.
- [x] Missing authority, invalid data, or insufficient space produces an actionable state and preserves original bytes; no unverified readiness claim or automatic first full transfer.
- [x] A complete deliberately fetched legacy installation, once verified, qualifies for subsequent automatic refresh without asking for a redundant first download.
- [x] Make adoption idempotent and restartable; preserve original usable storage until the adopted payload and committed metadata verify.
- [x] Account for temporary copy demand and retain the legacy reader's safe access if adoption cannot complete. Coordinate old Suite cleanup so adoption sources cannot disappear mid-migration.
- [x] Browser tests cover zero-body-redownload adoption, offline known/unknown authority, malformed/partial/stale/incompatible resources, quota failure, interruption before/after commit, repeat migration, and unaffected personal data.

## Comments

### Approved local implementation

Local approval supersedes the draft note. Migration recognizes only legacy Suite v1 hex cache names and exact full-resource paths, requires authoritative descriptor/manifest/hash/format agreement, preserves originals, and establishes installation consent only after atomic adoption. Successful adoption and repeat adoption without body redownload are exercised in desktop/mobile fixtures.

Remaining: exhaustive offline unknown-authority, malformed/stale/partial/incompatible and per-stage quota/crash cases, including legacy reader behavior after failed adoption. See [implementation record](../implementation.md).

This is current-origin cache migration only, not access to former Source App origins. Draft pending approval.

## Answer

Local criteria delivered. Browser tests now include offline-known/unknown authority, recognized/unrecognized identities, stale manifests, partial bytes, quota refusal, repeat zero-body adoption and forced worker termination before the active-pointer commit and after commit/before notification. Both recover safely and preserve original legacy bytes. Adoption uses the same tested digest/format/promotion path as normal installation; failure does not establish consent. See [implementation.md](../implementation.md) for final evidence.
