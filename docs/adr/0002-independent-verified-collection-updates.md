# Update Puzzle Collections independently while retaining a verified snapshot

The owner approved automatically downloading newer Puzzle Collections whenever the Suite is online and has sufficient space, including on mobile data, independently of Suite updates. Keep the last compatible Verified Collection Snapshot available until its replacement is completely downloaded and verified, then replace it atomically; insufficient space or an interrupted or failed replacement must leave the existing snapshot usable. This favors current offline content and continuity over manual-only or Wi-Fi-only updates, accepting mobile-data use and the temporary storage cost of retaining the usable snapshot during replacement.

## Scope and relationship to previous decisions

This accepted design decision deliberately supersedes the automatic-download prohibition in [ADR-0001](0001-single-origin-suite-with-transferred-sources.md) and the earlier [UX spec](../../.scratch/offline-chess-ux/spec.md). It also replaces the earlier requirement that collection availability be tied exclusively to the current Suite build: an existing snapshot remains usable while compatible, and collection updates have their own lifecycle. Required Tool readiness and collection availability remain distinct.

The approved PWA improvement scope includes atomic installs, persistence and quota handling, verification, a readiness screen, repair, download progress and resumption, avoidance of duplicate downloads, evaluation of chunking, personal backup/restore, actionable errors and retry, and mobile tests. Chunking is approved for evaluation, not selected as a required implementation. Browser storage persistence cannot guarantee immunity from eviction.

This records design approval only; it does not claim these improvements are implemented. [Offline readiness](../offline-readiness.md) describes the existing implementation. The Suite retains one origin, one root service worker, one manifest, and independent Tools; this decision introduces no account or cloud synchronization.
