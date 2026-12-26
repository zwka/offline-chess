# 10: Merge Generator and Blind Chess backup sections

What to build: Players merge generated work and drill history from Suite backups using the same preview/recovery flow, without replacing current activity or starting a timer.

Blocked by: 09 — preview, conflict identity, and staged restore/recovery journey.
Status: resolved
Approval: project owner approved local implementation; Slack waived. No publication authorized.
Spec: ../spec.md — decisions 7 and 8

- [x] Enable explicit Generator and Blind Chess sections, alone or with Reader, under the same preview and coordinated all-selected-sections restore.
- [x] Restore Generator inputs, themes, seed, matches, and complete generated Puzzle Set without a collection download or regeneration.
- [x] Restore Blind Chess completed Attempts and history/preference source data while preserving scoring and personal-best semantics.
- [x] Skip equivalent complete records, retain same-ID divergent records/metadata and conflicting preferences/activities with stable provenance, and keep repeat import idempotent.
- [x] Keep local activity/preferences as merge defaults; expose incoming alternatives with informative names, explicit activation, safe checkpoint, and confirmation.
- [x] Restore round prompt/remaining time and unfinished Generator work paused; never convert file selection or restore completion into Start/Resume.
- [x] Extend durable recovery and write coordination across selected local-storage and Reader stores; readers never expose a partial selected-section merge.
- [x] Browser tests cover all six drill activities, completed/unfinished history relationships, exact generated output, activity/preference conflicts, repeat import, multi-tab writes, quota failures, and interrupted multi-store restore.

## Comments

### Approved local implementation

Local approval supersedes the draft note. Added Generator output/activity and Blind Chess Attempts/activity merge, deterministic conflict identities, paused-state schema validation, labeled activity/preference alternatives and separately confirmed activation retaining the displaced current value. Incoming Handoff context is retained without replay.

Remaining: complete six-drill backup-specific round trips, same-ID Attempt/activity conflicts and finished-activity relinking, alternative activation and mixed-selection quota/failure cases. Preserved Handoff currently downloads as context rather than having an integrated Tool activation action. See [implementation record](../implementation.md).

Draft pending approval. Trainer remains visibly unavailable until ticket 11; partial supported-section restore is always an explicit player choice.

## Answer

Local criteria delivered. Generated output restores without regeneration; six actual drill activities preserve prompts/feedback/remaining time while paused. Same-ID Attempts retain stable alternatives and relink finished activities/nested alternatives; activation is separately confirmed and repeat import is stable. Retained Handoffs now recover content directly into Trainer's Library, with no replay, automatic Run or timer. Shared all-store interruption/quota/client barriers and full cross-Tool round trips are automated. See [implementation.md](../implementation.md).
