# Suite personal backup — local implementation

Open Offline readiness from any Tool and follow **Export / restore Suite personal backup**. Save/pause Tools and close other Suite tabs first. Alternatively, **Pause open Tools and export backup** checkpoints open clients and switches each to a passive paused cover page before acquiring exclusive access. Return to each Tool explicitly afterwards; no clock restarts automatically. A failed or unresponsive checkpoint refuses the whole export. Ordinary export and restore refuse live Tool leases rather than silently omitting work.

The unencrypted, local JSON archive includes Reader original PGN bytes/library/bookmarks/study, Generator inputs/output, Blind Chess Attempts/paused activity, Trainer sets/archive state/Run history/results/time, shared Theme, and retained recovery alternatives. It excludes collection bytes, Suite caches, update consent and disposable demo/transport flags. A download being offered does not prove an external file was saved.

The archive is versioned, includes per-section SHA-256 integrity and schema inventory, and has a 100-MiB file limit, expansion/node/depth bounds, byte-range checks and Tool-schema/content/reference validation. Unsupported or invalid data fails with a reason rather than being silently dropped. Old Reader snapshots must first be upgraded by opening Reader. Existing per-Tool formats are unchanged.

## Restore

All present supported sections are selected by default; absent sections cannot erase anything. Merge is the default. It preserves local activity/preferences, skips equivalent complete records and retains differing versions. Reader source/game references are remapped. Conflicting Attempts receive stable identities. Same-ID divergent Trainer Runs are retained, and competing active Runs receive separate copies of their referenced Puzzle Sets. Scores and timing are not recomputed.

Incoming activity/preference alternatives are discoverable on the backup page. Activation requires its own confirmation and retains the displaced local value. Timers remain paused and normal Tool Resume rules still apply.

Retained Handoffs have **Recover Handoff in Trainer**, a separately confirmed content import into Trainer's Library. Its explicit recovery entry does not enqueue/replay transport, consume even an unrelated already-pending Handoff, create a Run, or start solving. Existing conflicting Puzzle Sets are retained. Use Trainer's normal Start/Resume controls afterwards.

**Open retained Puzzle Solution Study** rechecks the referenced Run and Puzzle, including the solved/revealed gate, before activating the retained context and opening Reader. The former solution context is retained; ordinary PGN study is unchanged. Restore itself never opens a solution. Re-edited retained Trainer/Attempt conflicts get deterministic additional identities; repeating the same restore reuses the matching copy instead of multiplying alternatives. Same-name Reader sources are labeled with their retained-version IDs in the Library.

Replace is only a mode choice, not consent. A separate dialog names selected sections, warns about removals (including empty sections), offers a current export, and requires a second confirmation. A mandatory local recovery journal is retained even without an external export.

Before any selected-store write, storage headroom and the durable recovery journal must succeed. The journal holds checksummed pre/post states and validates that its selected sections cover every changed Tool. Interruption before the committed marker rolls back; after that marker recovery finishes. Every assembled Tool's entry gate recovers before starting Tool code, and locks prevent readers from seeing a partial selected-store restore. Failed or corrupt recovery blocks Tools instead of clearing data. A failed shared Theme read leaves backup controls usable and reports a named whole-export failure rather than crashing the page.

## Local coverage and remaining release checks

- Desktop/Pixel automation covers populated/empty archives, integrated context recovery, six paused drills, Attempt and nested active-Run conflicts, Reader metadata/variation alternatives, idempotence, checkpoint/read/download/journal/local-write failures, unknown headroom, explicit missing/empty sections, per-store interrupted replacement, committed-marker recovery and corrupt-journal refusal.
- Replacement shows category counts; representative large-file handling and memory/storage limits still need physical mobile measurements.
- Physical mobile file saving/picking, suspension, storage pressure, persistence and screen-reader behavior are unverified.

See [the local implementation record](../.scratch/verified-offline-updates/implementation.md); these limitations mean the 13-ticket effort is not yet fully accepted.
