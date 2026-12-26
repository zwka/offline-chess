# Verified offline updates and Suite personal backup

Status: in-progress
Approval: project owner explicitly approved all 13 tickets and local implementation in the approval card; confirmed by the owner's instruction in this session. Slack waived.
Authority: accepted ADR-0002 scope plus the owner's first-download and backup/restore decisions

## Problem Statement

Players need to trust that the Suite and their selected Puzzle Collection will work offline, including after an update, interrupted download, storage pressure, or browser restart. Today a partially installed Suite can replace a usable version; collection availability is tied to the Suite build; and recovery information does not provide a complete download, repair, or storage-management journey.

Personal data spans independent Tool stores. A collection cache is not a backup of imported PGNs, generated Puzzle Sets, Runs, drill history, preferences, or Saved Activities. Players need one portable local backup and a restore flow that does not silently discard conflicting work.

## Solution

Keep the browser-first PWA architecture and independent Tools. Install required Suite resources atomically, manage Puzzle Collections independently, and retain the last compatible Verified Collection Snapshot until a complete replacement passes verification and commits atomically.

Require an explicit first collection download, showing its size and explaining that subsequent refreshes are automatic, including on mobile data. Thereafter refresh when the Suite has execution time, connectivity, and enough space. Do not promise background execution after the browser suspends or closes the Suite.

Provide a responsive readiness screen reachable from the Landing Page and every Tool, with separate Tool and collection status, download progress, storage information, retry, and safe repair. Add local Suite personal backup/restore: merge by default, skip exact duplicates, keep conflicting versions, and offer optional replacement only after a separate destructive confirmation.

Local implementation is authorized. Acceptance checkboxes and implementation notes record delivered behavior; approval does not imply completion.

## User Stories

1. As a player, I want a failed Suite update to leave the previous Suite usable, so that I can continue offline.
2. As a player, I want every required Tool resource checked before activation, so that a partial install cannot masquerade as success.
3. As a player, I want an update to wait for a safe transition, so that active work and timers are not lost.
4. As a player, I want Tool readiness separate from Puzzle Collection availability, so that missing optional content does not block other Tools.
5. As a player, I want to approve my first collection download with its size disclosed, so that opening the Suite does not unexpectedly transfer hundreds of megabytes.
6. As a mobile player, I want later collection updates automatic on any available connection, so that my offline content stays current without repeated approval.
7. As a player, I want my compatible snapshot usable during an update, so that a failed replacement does not remove offline generation.
8. As a player, I want collection releases independent of Suite releases, so that a new Suite build does not force a duplicate collection download.
9. As a returning player, I want a valid legacy cached collection adopted without downloading it again, so that migration preserves bandwidth and offline access.
10. As a player, I want incompatible or unverified content identified honestly, so that stale metadata cannot imply offline availability.
11. As a player, I want real download and verification progress, so that I can distinguish work from a stalled operation.
12. As a player, I want interrupted transfers to resume safely where supported, so that mobile interruptions do not always waste the completed work.
13. As a player using multiple tabs or Tools, I want one coordinated download, so that concurrent requests do not multiply bandwidth and storage use.
14. As a player, I want storage estimates and persistence status explained, so that I can plan an offline download without assuming eviction is impossible.
15. As a player, I want insufficient-space errors before destructive changes, so that an update never sacrifices my usable snapshot or personal data.
16. As a player, I want actionable retry and repair choices, so that an error tells me what I can safely do next.
17. As a player, I want local readiness checks without a hidden collection download, so that checking status remains cheap and safe.
18. As a player, I want cache eviction detected on returning to the Suite, so that a previous success does not become a false promise.
19. As a player, I want one personal backup covering all four Tools, so that moving devices does not strand part of my work.
20. As a Reader user, I want original PGNs, library organization, and my study position preserved, so that restoring retains both content and context.
21. As a Generator user, I want filters, seed, and completed generated output backed up, so that a collection refresh does not change an already generated Puzzle Set.
22. As a Trainer user, I want Puzzle Sets, archive state, Runs, results, and Active Solving Time backed up, so that recovery does not reinterpret my training.
23. As a Blind Chess user, I want Attempts and paused activity restored, so that recovery neither loses history nor starts a clock.
24. As a player, I want shared Theme and durable preferences included, so that restoring feels familiar.
25. As a player, I want backup files to exclude redownloadable collections and Suite caches, so that personal recovery does not require a huge archive.
26. As a player, I want a restore preview with counts, duplicates, conflicts, and affected Tools, so that I know what will change before committing.
27. As a player, I want merge to keep existing work, skip exact duplicates, and retain conflicting versions, so that restoring an older backup is not destructive.
28. As a player, I want repeated restoration of the same backup to be idempotent, so that conflict copies do not multiply.
29. As a player, I want conflicting Saved Activities discoverable without replacing my current activity, so that retaining both is useful rather than hidden.
30. As a player, I want replacement to require a separate, explicit confirmation, so that choosing a file cannot erase local work.
31. As a player, I want interrupted restoration to recover consistently across all affected stores, so that a restart cannot expose half a restore.
32. As a player, I want corrupt, unsupported, or oversized backups rejected without altering my data, so that recovery attempts do not cause loss.
33. As a mobile player, I want touch-friendly, keyboard-accessible status and recovery controls, so that I can manage offline readiness on my actual device.
34. As a player, I want browser storage limitations and backup privacy explained, so that I understand both eviction risk and the sensitivity of my downloaded backup.

## Implementation Decisions

### 1. Settled design and sensible defaults

- The owner approved ADR-0002's full PWA improvement scope, automatic collection refresh including mobile data, and Suite backup merge by default with duplicate skipping, conflict retention, and separately confirmed optional replacement.
- First download is explicit per collection. The confirmation explains approximate transfer size, temporary storage demand, and automatic future refresh on mobile data. Merely entering a Tool, opening readiness, HEAD probing, or pressing Generate must not bypass this consent; a Generate journey needing the full collection routes to this same confirmation. Sample generation remains available.
- A complete compatible legacy collection already deliberately fetched through an existing Generator workflow counts as an existing installation after successful migration; it is not downloaded again for consent. An incomplete or unverifiable legacy cache does not establish installation or authorize a fresh full transfer.
- After initial installation, check release metadata at online foreground entry and reconnect, coalesced to at most once per day by default. Explicit Check for updates may bypass the interval. Retry transient failures with bounded backoff; do not loop continuously or duplicate jobs. Metadata checks may use the network; Verify local readiness does not.
- Cancel stops the current transfer and does not revoke initial installation consent. A cancelled automatic refresh waits for an explicit retry or the next eligible scheduled check, rather than immediately restarting. Removing a collection is a separate confirmed action that clears its installation consent and automatic refresh eligibility; never remove personal data.
- Keep new defaults explicit in this draft for owner approval. No further interview is required to prepare these drafts. Slack is waived; no Slack access or other external action is needed.

### 2. Suite install, activation, repair, and safe rollback

- Stage a new Suite version separately. Require all declared required resources, including the sample collection, to return acceptable responses and match the deployment resource descriptor before installation succeeds. A failed first install reports incomplete/unavailable; a failed update leaves the prior complete version active.
- Bind resources to one immutable deployment identity so a mixed deployment cannot pass by returning HTTP success alone. Required resources exclude the optional full collection.
- Do not forcibly replace a controlling worker while clients have unsaved work or incompatible active views. Present Update ready with a safe reload action; checkpoint Saved Activities and pause clocks before an approved transition. Coordinate multiple tabs and explain when another tab blocks completion.
- Preserve a previous complete Suite resource version through activation and a successful local readiness check of the new controller. A failed post-activation check offers retry or a compatible previous-version reload; do not serve a mixture of builds.
- Rollback is bounded, not an unlimited archive. Never select an older Suite or collection incompatible with current personal-data schemas. Keep data migrations additive or reversible throughout the rollback window; do not silently downgrade data. If safe rollback is unavailable, preserve data and give repair/export instructions instead.
- Repair fetches only missing or invalid resources for an explicitly chosen target and re-verifies before activation. It never clears all origin storage. Optional collection repair uses its independent lifecycle.

### 3. Independent Verified Collection Snapshots

- Give each collection release a stable collection ID, immutable release identity, format/schema compatibility, source metadata, compressed byte size, and content digest using established hashing implementations. A trusted same-origin release descriptor identifies the expected payload; no new cryptographic algorithm or security guarantee is proposed.
- Stream download and integrity verification with bounded memory, validate the manifest and format needed for generation, and check actual bytes against expected size and digest before promotion. HTTP success, Content-Length alone, or a persisted success flag is not sufficient.
- Keep collection storage outside disposable Suite-version caches. Stage candidates without overwriting the active snapshot; after complete verification, atomically commit an active-release pointer/record. Readers see either the complete old compatible release or the complete new one. Crash recovery must resolve a committed pointer only to complete verified payloads.
- Pin each in-flight generation to its selected immutable release. Existing generated Puzzle Sets and Runs remain self-contained and unchanged by refresh or collection removal.
- Compatibility is with the installed Suite's supported collection formats, not equality with its build identity. A newer incompatible release is reported as requiring a Suite update while a compatible local snapshot remains usable.
- A failed candidate never replaces or deletes the active compatible snapshot. After successful promotion, retire superseded payloads only when no reader or recovery operation still needs them. Do not promise indefinite collection history.
- Local checks inspect actual entries and expected sizes/verification metadata. Perform full digest verification at download, legacy adoption, and repair, not on every status opening. Missing/unreadable entries invalidate readiness; metadata is not a durable eviction guarantee.

### 4. Legacy migration and storage safeguards

- Inspect only recognized Suite-owned legacy cache identities and full-collection URLs. Do not trust arbitrary old-cache matches or treat the sample index as a full collection.
- Validate the legacy manifest, compatibility, actual payload size, and digest against an authoritative known release descriptor before adoption. Offline adoption requires locally available authoritative identity; otherwise retain legacy bytes and explain that verification requires connectivity. Do not falsely label an unverified legacy cache a Verified Collection Snapshot.
- Migration stages metadata/payload references safely and commits only after verification. It is restartable and idempotent. Preserve the old usable cache until new storage verifies; account for temporary copy space. If adoption cannot complete, leave legacy access intact where its old reader can safely use it, but do not upgrade its readiness claim.
- Old Suite cache cleanup must not delete legacy bytes being adopted or collection-owned storage. Personal-data stores and previous Tool backup formats remain intact.
- Request browser persistent storage from the explicit offline-setup/download journey where supported; report granted, denied, and unsupported outcomes. Declining persistence does not block use and does not authorize deleting personal data.
- Show approximate origin usage, quota, collection size, candidate/staging demand, and known retained-version costs without presenting estimates as exact free disk space. Preflight includes the existing snapshot plus replacement, migration copies where necessary, and a safety allowance.
- Actual quota/write failures remain authoritative. If a space estimate is unavailable, explain uncertainty and require an explicit attempt before a large automatic candidate starts. Reuse that attempt only for its target; do not silently waive later automatic preflight.
- Stop safely on quota failure; retain personal data and the active compatible snapshot. Offer retry after freeing space, export personal backup, or confirmed removal of a chosen optional collection. Garbage-collect only owned orphan staging data and versions proven unreferenced; never use broad cache or origin clearing.

### 5. Progress, resumption, deduplication, and chunking evaluation

- One origin-wide coordinator owns a transfer per collection/release, shared by Generator, readiness, and concurrent clients. Persist job identity and safe checkpoints so worker termination and tab reload do not create duplicate successful transfers.
- Display queued, downloading bytes/total when known, verifying, paused/interrupted, failed, and completed stages. Unknown totals use indeterminate progress; do not invent percentages or completion estimates.
- Prefer immutable payload URLs and validated HTTP Range resumption with a stable validator. Accept only matching ranges and identity; changed content, invalid ranges, or unsupported resume safely restart the candidate with an explanation. Never append bytes from different releases.
- Browser termination may stop work. Resume on a later eligible foreground opportunity; do not claim reliable closed-app background downloads.
- Evaluate chunked payloads against a monolithic resumable release using representative mobile memory, storage amplification, recovery, request overhead, and hosting support. Record evidence and the chosen approach in the delivery ticket. Chunking is not mandatory; absent a demonstrated need, keep the simpler immutable monolithic payload with safe supported resumption and honest restart fallback.

### 6. Readiness and actionable recovery

- Extend the existing quiet status control into a readiness screen reachable from the Landing Page and every Tool, preserving the Landing Page as an equally accessible Tool chooser.
- Report required Tool readiness, sample availability, and each installed/available full collection separately. Show active local release and newer release/job status simultaneously: “Available offline; update paused” is not “Unavailable.”
- Tool states include checking, ready, incomplete, update ready, repair in progress, and check failed. Collection states include not downloaded, checking, available offline, update available, queued/downloading/verifying, paused, insufficient space, failed, incompatible, and evicted/missing.
- Pair errors with a reason, what remains usable, and an appropriate action: Download, Resume/Retry, Free space, Recheck locally, Check for updates, Repair, Update Suite, or Export backup. A failed storage read is not an empty successful collection.
- Local recheck never fetches collection bodies or starts repair. Automatic refresh may run independently after consent, but opening readiness is not its trigger and must not create duplicate transfers.
- Invalidate/recheck on controller changes, commits, cache changes, foreground/focus, reconnect, explicit recheck, and periodic visible-page checks. Show verification recency and the possibility of eviction between checks.
- Controls must work on narrow touch screens, with keyboard and screen readers, visible focus, non-color-only states, and announced progress/errors without excessive announcements.

### 7. Suite personal backup coverage and format

- Export one versioned, local downloadable archive with an inventory, export time, supported Tool schemas, original content, and validated relationships. It contains personal data, not required-resource caches, downloaded Puzzle Collections, partial transfers, or disposable runtime flags. No server upload or account is introduced.
- Reader coverage: original PGN bytes, source metadata and library organization, source/game identities, per-source bookmarks, and current normal study game/move/variation/orientation.
- Generator coverage: durable inputs, selected Tactic Themes, seed, generated output, and Saved Activity.
- Trainer coverage: all Puzzle Sets including Archived Puzzle Sets, Runs of every status, Puzzle Results, current progress, and Active Solving Time.
- Blind Chess coverage: completed Attempts, history/personal-best source data, preferences, and unfinished/preparation activity with paused remaining time.
- Include shared Theme, durable Tool preferences, and restorable Saved Activities. Preserve meaningful pending Handoff and Puzzle Solution Study context only with valid referenced content; exclude transport acknowledgements and replay markers. Restoring must not automatically consume a Handoff, reveal an unsolved solution, create a Run, or start a timer.
- Coordinate a consistent checkpoint across independent stores and active clients; briefly pause/checkpoint active work as needed, excluding the pause from Active Solving Time. If a Tool cannot be read or checkpointed, fail the whole export with a specific reason rather than silently omitting it.
- Warn that the file contains private local content and is not encrypted by this feature. Exporting does not prove that a user saved the downloaded file externally. Preserve existing per-Tool import/export formats; the new Suite archive does not silently change their semantics.

### 8. Merge restore, conflict retention, and optional replace

- Validate archive structure, supported versions, limits, content integrity, and relationships before writes. Parse imported text as data, never executable markup. Reject corrupt, unsupported-newer, inconsistent, or excessively expanded archives without mutation and with a specific message.
- Preview the affected Tools/categories and counts of new, exact duplicate, and conflicting items. Merge is selected by default. During incremental delivery, allow only explicitly selected supported Tool sections; never pretend an unsupported section was restored.
- Exact duplicates are equivalent complete records/graphs after supported normalization, not merely equal IDs or filenames. Preserve distinct metadata versions and distinct Runs/Attempts even if their source content matches. Skip exact duplicates without changing local archive flags, preferences, or progress.
- Keep both conflicting versions using stable provenance and deterministic import identity mapping; remap dependent references. Reimporting the same archive does not create more conflict copies. Show a restore summary and a discoverable way to open retained alternatives.
- Keep the current local Saved Activity and preferences as the default on merge. Store incoming conflicting activities/preferences as labeled recoverable alternatives; explicitly activating an alternative checkpoints and confirms replacement of the current activity. This is restore conflict recovery, not a general multiple-draft editor.
- Preserve Trainer's one-active-Run-per-Puzzle-Set rule. If two retained active Runs compete for the same set, retain the incoming Run and a separately identified copy of its referenced Puzzle Set, remapping references; do not silently abandon either Run or recompute scores. Conflicting same-ID Runs must not be dropped.
- Coordinate restore against all affected clients/stores with a durable recovery journal or equivalent staged commit. Block conflicting edits and automatic reloads during commit. Readers must not observe a partially restored cross-Tool state. On interruption, recover before exposing affected Tools; rollback to the exact pre-restore state or finish the verified transaction. Release locks safely after recovery.
- Preflight space for staged data and rollback material. If space or journaling is unavailable, refuse to mutate; do not fall back to best-effort sequential writes. Interrupted export does not affect local data.
- Optional Replace affects only previewed selected personal-data sections; all four Tools and shared preferences may be selected for a full personal restore. It does not replace Suite caches, collection snapshots, or update consent.
- Selecting Replace is not confirmation. Show a separate destructive confirmation naming affected sections and removals, offer a pre-replacement personal export, and permit cancellation without writes. A recovery copy/journal is mandatory even if the user declines an external export; if it cannot be safely retained, refuse replacement.
- Successful replacement matches the selected archive sections, including explicit empty sections. Unselected Tool data stays unchanged. Missing sections are not interpreted as consent to erase. Timers remain paused and normal Resume rules apply after either restore mode.

## Testing Decisions

- Primary seam: the assembled Suite in a real browser through existing Playwright journeys, navigation, worker messages, cache boundaries, local files, and Tool controls. This reuses the previously owner-approved Suite seam; approval of this new draft and ticket breakdown remains pending.
- Prior art includes required-resource and full-index readiness, offline navigation, Generator Handoff, Saved Activity, Reader library/study, Trainer archive, and Active Solving Time journeys. The current root configuration runs desktop Chromium only; mobile coverage is planned work, not an existing guarantee.
- Add focused deterministic tests only where needed for release/restore validation, range identity, conflict mapping, recovery journal transitions, and quota failures. Assert observable data preservation and recovery rather than cache names, private component state, or CSS structure.
- Use tiny local immutable collection releases and deterministic PGNs/Puzzle Sets/Attempts. Never download the production full collection in CI. Model real worker termination, failed HTTP responses, malformed manifests, equal-size digest corruption, unknown lengths, quota failures, and interrupted writes.
- Required update cases: first-install failure, incomplete replacement with old version still offline-usable, safe activation with multiple tabs, post-activation failure/compatible rollback, incompatible rollback refusal, and personal-data preservation.
- Required collection cases: zero full-body transfer before explicit consent, no hidden HEAD warming, automatic refresh after consent including simulated cellular/unknown network type, old snapshot usable throughout failure, compatibility independent of Suite build, atomic promotion, pinned generation, resumption/restart fallback, deduplicated jobs, removal/reconsent, and no full-index precache.
- Required migration cases: complete legacy adoption without network body transfer, offline-known identity, missing authority, partial/malformed/stale/incompatible legacy content, quota/crash at each commit stage, repeat migration, and cleanup that preserves collections and personal stores.
- Required backup cases: full cross-Tool round trip, empty archive sections, exact duplicates, same-ID divergent records, metadata-only conflicts, conflicting active Runs/activities/preferences, repeat import idempotence, remapped references, no automatic Handoff/solution exposure, malformed/newer/oversized input, cancellation, space failure, concurrent tabs, and interruption/recovery at every affected-store boundary.
- Test that importing/restoring never starts clocks, accumulates closed-time Active Solving Time, changes First-Try Solve semantics, silently abandons Runs, or loses unrelated normal Reader study.
- Add mobile browser automation with narrow touch viewports and supported service-worker/storage behavior. Complete physical Android Chrome installed-PWA testing for installation, mobile-data refresh, offline cold launch of all four Tools, suspension/resume, storage pressure, and backup download/file restore.
- Include iOS Safari/Add to Home Screen smoke checks where supported for persistence limitations, suspension, file save/picker restore, offline launch, and readable recovery messages. Record device/OS/browser and unsupported behavior rather than claiming parity.
- Physical-device and assistive-technology results must be recorded separately from emulation; a missing device is a pending release check, not a pass. No production implementation, test execution, mobile validation, or performance measurement is claimed by this draft.

## Out of Scope

- Native Android/iOS rewrite, framework replacement, backend, accounts, cloud synchronization, Slack integration, external publication, or commits in this session. Local implementation and automated local tests are authorized; branches/index changes, deployment, external services, private devices, destructive cleanup, other models, and delegation are not.
- Migration from former Source App origins; this migration concerns recognized legacy caches on the current Suite origin.
- Mandatory chunking, guaranteed closed-app/background transfer, unlimited version history, or immunity from browser/OS eviction.
- Changing chess rules, scoring, generator selection semantics, or existing per-Tool backup formats without a separately scoped decision.
- A general multiple-draft manager, encrypted backup feature, or inclusion of redownloadable public collections in personal backups.

## Further Notes

- ADR-0002 supersedes earlier prohibitions on automatic collection downloads and build-bound collection availability. The owner's explicit Suite backup decision also supersedes the older UX spec's exclusion of a Suite-wide backup format. Other single-origin and independent-Tool boundaries remain intact.
- Existing glossary and ADR edits were read and preserved unchanged. This draft records remaining defaults without presenting them as already accepted ADR amendments.
- Installed grill-with-docs instructions were read and its grilling/domain-modeling guidance loaded. The owner's approved choices and permission to use sensible defaults close the remaining design branches for drafting; all defaults remain reviewable here.
- Installed to-spec then to-tickets workflows were applied locally. Their publication, ready-for-agent labeling, and approval-before-final-ticket requirements are overridden by the owner's instruction to create approval-pending drafts only. No external tracker, Source App tracker, or Slack action is authorized.
- Ticket drafts live in `issues/`, numbered in dependency order. Their Status remains needs-triage until the owner approves publication and execution readiness. Dependencies describe future implementation order, not permission to begin now.

### Approved local ticket breakdown

| # | Title | Blocked by | Demoable outcome |
| --- | --- | --- | --- |
| 01 | Install and recover Suite versions atomically | None | Failed updates retain the usable Suite; activation and rollback preserve work. |
| 02 | Download the first Verified Collection Snapshot explicitly | None | Consent, verified staged download, and offline generation work end to end. |
| 03 | Adopt legacy collection caches without data loss | 01, 02 | A recognized valid cache survives upgrade and is adopted without redownload. |
| 04 | Guard offline downloads with persistence and quota handling | 02 | Players see storage limits and recover from insufficient space safely. |
| 05 | Refresh compatible Puzzle Collections automatically | 03, 04 | New releases refresh on mobile data without sacrificing the active snapshot. |
| 06 | Resume and deduplicate collection transfers | 05 | Concurrent/interrupted jobs recover safely; chunking evaluation is evidenced. |
| 07 | Expose actionable readiness and targeted repair | 01, 06 | Players can diagnose and repair readiness from the Landing Page or any Tool. |
| 08 | Export a consistent Suite personal backup | None | One local file captures all four Tools with explicit failures and exclusions. |
| 09 | Merge and recover Reader data from Suite backups | 08 | Previewed Reader restore preserves duplicates, conflicts, references, and crash safety. |
| 10 | Merge Generator and Blind Chess backup sections | 09 | Generated output, drill history, and activity conflicts restore safely. |
| 11 | Merge Trainer history and complete cross-Tool restore | 10 | One Suite merge retains active-Run conflicts and all cross-Tool relationships. |
| 12 | Offer separately confirmed personal-data replacement | 11 | Selected sections replace only after explicit confirmation, with safe recovery. |
| 13 | Verify mobile offline-update and recovery journeys | 07, 12 | Automated and physical-device evidence covers the full ADR scope. |

## Local execution approval and implementation record

project owner explicitly approved this spec, all 13 tickets, and local implementation in the approval card, as confirmed by the owner's execution instruction. Slack is waived. This supersedes the approval-pending/draft-only wording retained above from drafting history; it does not authorize publication, commits, branch/index changes, deployment, external services, private-device access, destructive cleanup, other models, or delegation.

The installed `implement-spec` instructions were read and adapted to those boundaries: one local working tree, sequential dependency-frontier implementation, local tests and self-review, no integration branch/subagents/merges/PR. See [implementation.md](implementation.md) for delivered behavior, actual results and uncompleted acceptance work. No ticket is declared fully resolved merely because baseline code exists.

### Continued local acceptance

The continuation delivers integrated retained Handoff/Puzzle Solution Study activation, coordinated live-client checkpoint export, nested conflict recovery, storage/recency presentation, keyboard/modal accessibility and expanded real-worker/failure/recovery coverage. Tickets 01–05 and 07–12 have local acceptance Answers with evidence pointers. Tickets 06 and 13 remain in-progress for representative physical mobile/hosting measurements and physical Android/iOS/assistive-technology release checks. The overall spec remains in-progress until those checks are actually performed; emulation is not a physical-device pass. Final focused/full test commands and all observed failures are recorded in `implementation.md`.
