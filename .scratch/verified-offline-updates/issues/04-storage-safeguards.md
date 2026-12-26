# 04: Guard offline downloads with persistence and quota handling

What to build: Players can see storage limitations, request persistence during explicit offline setup, and resolve insufficient space without sacrificing personal data or their active snapshot.

Blocked by: 02 — collection download and staging journey.
Status: resolved
Approval: project owner approved local implementation; Slack waived. No publication authorized.
Spec: ../spec.md — decision 4

- [x] Request persistence from an explicit setup/download action where supported; distinguish granted, denied, unsupported, and unavailable outcomes without promising eviction immunity.
- [x] Show approximate origin usage/quota and target transfer/staging demand, including active/retained data, migration-copy costs where applicable, and a safety allowance.
- [x] Block an automatic candidate when sufficient headroom cannot be established. When estimates are unavailable, offer an explicitly approved attempt scoped to that candidate.
- [x] Treat actual quota/write failure as authoritative; preserve the active compatible snapshot and all personal stores.
- [x] Provide safe retry/free-space instructions and separately confirmed optional-collection removal; do not clear origin storage or personal history.
- [x] Clean only owned orphan staging and unreferenced versions, coordinated with active readers and migrations.
- [x] Browser tests cover supported/denied/missing APIs, inaccurate estimates, quota failures during staging/commit, safe cleanup, removal/reconsent, and preserved offline generation.

## Comments

### Approved local implementation

Local approval supersedes the draft note. Explicit setup requests persistence and reports outcomes/estimates; worker preflight includes replacement bytes and a safety allowance, unknown estimates require explicit target attempts, quota exceptions preserve active data, and removal separately confirms eligibility clearing. Collection retirement uses atomic metadata/pin decisions and only owned unreferenced chunks.

Remaining: readiness-wide storage inventory/retained-cost presentation and persistence-denied/missing/inaccurate-estimate, actual write-quota and active-reader cleanup acceptance cases. The existing insufficient-headroom fixture proves refusal before body transfer, not every quota boundary. See [implementation record](../implementation.md).

Draft pending approval. Backup actions can be linked once the backup slice exists; do not claim an unavailable export action works.

## Answer

Local criteria delivered. Readiness inventories active/retained/staged costs, candidate demand, safety allowance, origin estimates and persistence uncertainty. Tests cover granted/denied/unsupported/unavailable persistence, low/unknown headroom, injected actual chunk/pointer write quota errors with the old body still readable, scoped explicit attempts, confirmed removal/reconsent and pinned retirement. Preflight reclaims only owned orphan staging; unknown entries and all personal stores survive. Backup/free-space instructions are operational. See [implementation.md](../implementation.md).
