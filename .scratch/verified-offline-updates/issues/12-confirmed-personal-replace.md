# 12: Offer separately confirmed personal-data replacement

What to build: A player can deliberately replace selected personal-data sections from a Suite backup, with clear removal preview, a separate destructive confirmation, and reliable recovery.

Blocked by: 11 — complete validated Suite restore and cross-store recovery.
Status: resolved
Approval: project owner approved local implementation; Slack waived. No publication authorized.
Spec: ../spec.md — decision 8

- [x] Keep Merge selected by default. Selecting Replace shows affected Tools/categories and removals but performs no writes.
- [x] Require a separate explicit destructive confirmation, naming selected sections and offering pre-replacement export; cancellation at any stage leaves all data unchanged.
- [x] Retain mandatory local pre-restore recovery material even when the player declines an external export. Refuse replacement if quota or storage availability cannot support safe recovery.
- [x] Replace only selected present sections, including intentionally empty sections; absent sections and unselected Tools remain untouched.
- [x] Do not alter Suite required-resource caches, collection snapshots, update consent, or public-content downloads.
- [x] Restore exact selected personal records/references under the existing staged commit/write barrier; after interruption roll back exactly or finish the verified operation before exposing affected Tools.
- [x] Timers remain paused and normal Resume/Start fresh behavior still applies after replacement.
- [x] Browser tests cover both confirmations, keyboard/touch cancellation, exported recovery file, empty/missing/unselected sections, quota failure, competing tabs, crash at each boundary, and unchanged optional collection availability.

## Comments

### Approved local implementation

Local approval supersedes the draft note. Merge remains default. Replacement now previews selected categories/counts, requires its own destructive dialog, offers a pre-export, mandates local recovery material, honors empty/unselected sections, and never writes collection/update storage. Cancellation and interrupted replacement after each of Reader/Generator/Blind/Trainer/shared boundaries are exercised in browser fixtures, with exact pre-state recovery.

Remaining: missing-section/large-category combinations, actual quota/journal failures, commit-marker recovery and selected-context semantics alongside the incomplete context activation in ticket 11. Physical mobile confirmation/file handling is pending. See [implementation record](../implementation.md).

Draft pending approval. A destructive checkbox or file-selection action alone is never the required confirmation.

## Answer

Local criteria delivered. Separate destructive dialogs name selected sections/removals, have accessible descriptions and safe cancellation focus, and offer pre-export. Tests cover explicit empty sections, absent/unselected sections, both confirmation stages, unknown headroom and actual journal/local-write failures, live-client refusal, each prepared-store boundary, committed recovery and cleanup failure after commit. Recovery remains mandatory; collections/consent/caches are outside the personal write inventory. Timers remain paused. Physical file/confirmation usability remains unverified under 13. See [implementation.md](../implementation.md).
