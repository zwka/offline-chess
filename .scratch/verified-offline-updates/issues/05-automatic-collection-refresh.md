# 05: Refresh compatible Puzzle Collections automatically

What to build: Installed collections refresh automatically whenever an eligible online execution opportunity and sufficient space exist, including on mobile data, while the compatible local snapshot remains usable.

Blocked by: 03 — legacy adoption eligibility; 04 — safe storage preflight.
Status: resolved
Approval: project owner approved local implementation; Slack waived. No publication authorized.
Spec: ../spec.md — decisions 1, 3, and 4

- [x] Schedule coalesced foreground/reconnect metadata checks at most once daily by default, with explicit Check for updates and bounded transient-failure backoff.
- [x] Refresh installed/verified migrated collections on cellular, Wi-Fi, or unknown network type; absence of a network-information API cannot imply Wi-Fi-only behavior.
- [x] Never automatically install a never-consented collection or restart a user-cancelled candidate immediately; honor the next eligible check or explicit retry.
- [x] Keep active local release status separate from newer-release status; incompatible releases request a Suite update without removing a compatible snapshot.
- [x] Replace only after complete verification and atomic commit; failed network, storage, verification, or worker lifecycle leaves the old release offline-usable.
- [x] Preserve in-flight generation's pinned release and clean superseded bytes only after readers/recovery no longer need them.
- [x] Browser tests cover mobile/unknown network eligibility, first-download gating, schedule/backoff, cancellation, compatibility across Suite builds, pinned generation, and failure at every promotion stage.

## Comments

### Approved local implementation

Local approval supersedes the draft note. Added origin-coalesced daily foreground/reconnect metadata checks, explicit checks, bounded retry intervals, installed-only refresh, cancellation deferral, compatibility checks and old-snapshot preservation. Cellular and absent network-information fixture journeys exercise failed candidates followed by verified replacement.

Remaining: deterministic daily/backoff/cancel/incompatible-release and pinned-generation interleaving/worker-lifecycle fault matrices. No closed-app background execution is claimed. See [implementation record](../implementation.md).

Draft pending approval. Background execution after suspension/closure is not guaranteed.

## Answer

Local criteria delivered. Tests cover daily coalescing, bounded failed-metadata backoff, cellular/unknown network eligibility, no automatic first install, stalled cancellation/deferral and explicit retry, incompatible release reporting, candidate quota/integrity failure, forced worker restart and pinned old-release reads through promotion. Closed-app background completion is still not promised. See the final focused/full results in [implementation.md](../implementation.md).
