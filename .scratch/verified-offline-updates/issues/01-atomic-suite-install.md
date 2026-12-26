# 01: Install and recover Suite versions atomically

What to build: A required-resource update either installs one complete Suite version or leaves the prior complete version usable offline. Players control a safe activation and can recover from a failed new controller without losing personal work.

Blocked by: None (independent draft frontier).
Status: resolved
Approval: project owner approved local implementation; Slack waived. No publication authorized.
Spec: ../spec.md — decisions 2 and 4

- [x] Stage and verify every required resource against one deployment identity; reject failed, missing, or mixed-version resources before activation. Keep full Puzzle Collections outside mandatory precaching.
- [x] A failed first install reports incomplete; a failed replacement retains the old complete Suite and all four Tools offline.
- [x] Present an update-ready safe reload flow; checkpoint work, pause clocks, and coordinate other tabs rather than forcing a controller transition.
- [x] Retain a complete previous version until the new controller passes local readiness. Offer compatible rollback/reload or targeted required-resource retry without mixed-build responses.
- [x] Refuse schema-incompatible rollback while preserving data; document the bounded additive/reversible migration window.
- [x] Narrow cleanup to unreferenced Suite-owned resources; preserve recognized legacy collection resources pending adoption and all personal stores.
- [x] Browser tests cover partial install, failed update, offline navigation, multi-tab activation, interrupted activation, failed post-activation verification, compatible/incompatible rollback, and unchanged Saved Activities/history.

## Comments

### Approved local implementation

project owner's approval supersedes the historical draft restriction below. Implemented per-resource deployment hashes, install rejection, build-specific serving, checkpointed single-client activation, schema-gated previous-version reload, targeted repair, conservative legacy preservation and retired-version cleanup. Browser coverage is in `tests/e2e/verified-updates.spec.ts`, readiness and PWA journeys.

Status remains in-progress: complete the interrupted-activation/post-activation fault matrix, all-Tool checkpoint failures and staging-retirement tests before acceptance. Personal schema changes must remain additive/reversible while `DATA_SCHEMA = 1` is rollback-compatible. See [implementation record](../implementation.md).

## Answer

Local criteria delivered; the historical draft/open-matrix comments above are superseded. Required-byte rejection, preserved offline Tools, blocked/vetoed activation, post-activation corruption/rollback, schema refusal, targeted repair and bounded retirement are covered by `verified-updates`, `offline-readiness` and `pwa-offline`. Failed never-complete staging is now narrowly removed; legacy adoption sources and unrelated caches survive. See the continuation and final run record in [implementation.md](../implementation.md). Physical platform validation belongs to 13. Traced failures identified and corrected the multi-tab fixture's competing same-URL worker registration; the regression now asserts the chosen worker and active/previous pointers after a deliberate late Tool registration.
