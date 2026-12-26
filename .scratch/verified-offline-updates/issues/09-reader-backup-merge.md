# 09: Merge and recover Reader data from Suite backups

What to build: A player previews and merges the Reader section of a Suite backup while retaining local PGNs and study state, with a restore transaction that recovers safely after interruption.

Blocked by: 08 — Suite archive and consistent personal-data snapshot.
Status: resolved
Approval: project owner approved local implementation; Slack waived. No publication authorized.
Spec: ../spec.md — decision 8

- [x] Add file validation and preview with supported schemas, bounded sizes/expansion, original-content integrity, relationships, and counts of additions, exact duplicates, and conflicts; reject bad input before writes.
- [x] Initially enable only explicit Reader-section selection and clearly mark other sections as not yet supported; never report a whole-Suite restore success. (Superseded incremental stage: all four sections now supported.)
- [x] Merge Reader original PGNs, source/game metadata, organization, bookmarks, and study state. IDs/filenames alone cannot establish duplicates.
- [x] Keep exact duplicates unchanged, retain divergent versions with stable provenance/remapped source/game references, and make repeat import idempotent.
- [x] Keep the current local study active; expose incoming conflicting study/preferences as labeled recoverable alternatives with checkpoint/confirmation before activation.
- [x] Establish staged commit and durable recovery across affected Reader stores, with client write coordination, quota preflight, and preserved pre-restore data. Recover before affected views reopen after a crash.
- [x] Browser tests cover exact byte/variation restoration, metadata-only conflicts, repeated restore, unsafe text, malformed/newer/oversized archives, cancellation, blocked tabs, quota failure, and interruption at each storage boundary.

## Comments

### Approved local implementation

Local approval supersedes the draft note. Implemented bounded archive validation, explicit section preview, full Reader source-graph comparison/remapping, current-study preservation and retained alternatives. Checksummed pre/post recovery journals plus pre-entry shared/exclusive locks provide logical cross-store recovery. Original bytes, study/output round trip and repeat-import stability are covered by browser journeys.

Remaining: metadata-only/conflicting same-ID source graphs, discoverable same-name source versions, deep variation alternatives, malformed/newer/oversized, quota/corrupt-journal and every journal phase tests. See [implementation record](../implementation.md).

Draft pending approval. Recovery machinery is delivered with this first live restore slice, not deferred until replacement.

## Answer

Local criteria delivered; the Reader-only incremental stage is superseded by all supported explicit section selections. Tests retain same-byte metadata conflicts, give same-name sources discoverable version labels, remap original-byte/source/game/bookmark graphs and deep variation/orientation alternatives, preserve current study and prove repeated import idempotence. Corrupt/newer/oversized files, unknown headroom, journal/local-write failure, each selected-store prepared boundary, committed recovery and corrupt-journal entry refusal are covered by the shared transaction suite. See [implementation.md](../implementation.md).
