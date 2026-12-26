# 11: Merge Trainer history and complete cross-Tool restore

What to build: Players merge all four Tools in one Suite restore, retaining Trainer history and conflicting active Runs without dropping records or corrupting cross-Tool context.

Blocked by: 10 — multi-Tool preview, conflict retention, and recovery.
Status: resolved
Approval: project owner approved local implementation; Slack waived. No publication authorized.
Spec: ../spec.md — decisions 7 and 8

- [x] Add Trainer sets/archive metadata, Runs of every status, Puzzle Results, progress, and Active Solving Time to the selected-section preview and restore transaction.
- [x] Default to all supported present personal-data sections, including shared preferences; retain explicit section selection and clear counts.
- [x] Skip exact record/graph duplicates without changing local archive flags or progress; keep divergent same-ID Runs and archive metadata with stable identity mapping.
- [x] Retain competing active Runs by giving the incoming Run a separately identified referenced Puzzle Set; preserve the one-active-Run-per-set invariant without abandoning either Run or changing scores/time.
- [x] Remap dependent cross-Tool references, including retained Handoff/solution context, and suppress automatic consumption, automatic Run creation, and premature solution exposure.
- [x] Expose retained activities/preferences/versions for deliberate activation while keeping existing local selections as merge defaults.
- [x] Commit/recover all selected stores as one logical operation under write coordination; reject unsafe quota/concurrency conditions before mutation.
- [x] Browser tests perform full Suite export/merge/re-export round trips, repeat import, metadata/content/Run conflicts, active-Run duplication mapping, archive recovery, paused timers, and cross-Tool crash recovery at every store boundary.
- [x] Existing per-Tool backup routes continue to work under their existing documented contracts; the Suite merge must not inherit silent conflict dropping from older Trainer restore.

## Comments

### Approved local implementation

Local approval supersedes the draft note. Added Trainer sets/archive wrappers, every stored Run/result/time, complete-record conflict mapping and a copied Puzzle Set for competing incoming active Runs. Same-ID active-Run divergence and repeat merge are exercised without score/time recomputation. All selected stores use the same journal/write barrier.

Remaining: full populated Suite graph/conflict/archival matrix and committed-marker interruption cases. Re-edited retained conflicts conservatively refuse a new restore instead of overwriting them. Incoming Puzzle Solution Study/Handoff activation is incomplete (context retention/download only); this ticket is not closed. See [implementation record](../implementation.md).

Draft pending approval. Do not create new scoring or Run-status semantics to avoid resolving a restore conflict.

## Answer

Local criteria delivered. Same-ID divergent and re-edited imported active Runs receive deterministic copies and independently referenced Puzzle Sets without score/time recomputation; repeating import reuses exact copies. Incoming graphs are not rebuilt from edited retained local sets. Populated four-Tool round trips and explicit gated Handoff/solution recovery are integrated; no restore opens a solution or creates a Run. Both prepared per-store recovery and committed-marker/cleanup-failure recovery are tested. Existing per-Tool contracts remain unchanged. See [implementation.md](../implementation.md).
