# Offline status UI — proposed tickets

Status: approved; recorded as separate local issues
Approval: project owner approved all three drafts, test seam and blocking edges on 2026-12-26. Slack waived.
Source: [Offline status UI spec](spec.md).

These exactly three approved vertical slices are now recorded in [issues/](issues/). The approval supersedes the original approval-pending language retained below as draft history. Local edits and isolated-copy tests are authorized; no external publication or git operations are authorized.

## Proposed breakdown

1. **Status and layout** — **Blocked by:** None. **Delivers:** consistent combined Offline Readiness and a minimal responsive dialog, with diagnostics/maintenance retained behind collapsed Advanced.
2. **One-tap progress** — **Blocked by:** 01. **Delivers:** one informed activation starts a release-bound download with immediate honest progress and safe failure/retry.
3. **Contextual help and advanced actions** — **Blocked by:** 01. **Delivers:** accessible help beside routine and advanced actions, with tested diagnostic access and preserved recovery/destructive safeguards.

All tickets reuse the existing assembled-Suite browser seam and include their own end-to-end tests. Ticket 03 does not require Ticket 02: it can explain and test the current download action and advanced controls independently; Ticket 02 must keep the adjacent help contract when replacing the download interaction. No schema/API redesign or broad prefactor is needed.

## 01: Status and layout

**What to build:** From the Landing Page and every Tool, players see the same conservative combined status in the main button and readiness dialog. The normal panel highlights component availability and the next useful action while detailed diagnostics and maintenance remain accessible under collapsed Advanced.

**Blocked by:** None (technically independent; approval still required).

**Status:** needs-triage

### Acceptance criteria

- [ ] Main button and dialog both show red Not ready whenever required Tool resources OR the full compatible Verified Collection Snapshot are not verified; green Ready appears only when both are verified. Checking is subordinate feedback, not premature Ready.
- [ ] A relevant current error takes precedence as orange Error in both places, with brief cause, safe recovery, and what remains usable. Routine successful checks do not hide an unresolved failed replacement; relevant successful recovery clears obsolete errors.
- [ ] Tools/sample and full-collection component summaries remain truthful and separate. Missing optional content does not disable working Tools or sample generation. Newer candidate metadata does not invalidate a compatible verified snapshot; failed refresh preserves it.
- [ ] Both headlines respond together to Tool checks and collection-only updates; stale asynchronous results cannot overwrite the latest outcome.
- [ ] Normal content is limited to the combined status, two short component summaries, relevant action, brief progress/recovery, Recheck, Advanced, and Close. Urgent recovery stays reachable without Advanced.
- [ ] Advanced is collapsed on each new dialog opening and retains current diagnostics, recency, storage caveats, and applicable maintenance/backup actions; no existing capability is silently removed.
- [ ] The dialog works at 320 CSS pixels and existing phone/desktop sizes, in both Themes, without horizontal overflow; touch targets, contrast, visible focus, named controls, modal traversal, Escape/Close, and opener focus return are preserved.
- [ ] Browser tests cover the joint status matrix, unsupported verification, eviction, operation errors with retained usable data, candidate-vs-local state, error recovery, collection-only changes, all five entry surfaces, and both headline locations.
- [ ] Tests prove opening, local Recheck, and disclosure do not initiate a full transfer and working Tools/personal data remain usable. Existing Tool-only headline expectations are updated without weakening worker/data assertions.

**Demo:** With verified Tools and no full snapshot, open the dialog from any surface: both locations say Not ready, the Tools row says usable, and Advanced is collapsed. Verify both components for Ready; inject a failed replacement for Error while retaining usable content.

## 02: One-tap progress

**What to build:** Players see the advertised full-collection size and mobile-data policy, activate Download once, and receive immediate progress without an extra confirmation, while consent, transfer safety, and working data remain protected.

**Blocked by:** 01 — Status and layout (shared status/action/progress presentation).

**Status:** needs-triage

### Acceptance criteria

- [ ] Before activation, the visible Download full collection label includes the current descriptor-derived human-readable size, and the adjacent line says exactly “Automatic updates may use mobile data.” Both are accessible to assistive technology and wrap safely on narrow phones.
- [ ] No actionable informed download is offered for missing/invalid descriptor or unknown size; give a safe metadata-check route rather than an invented estimate.
- [ ] One activation captures the disclosed release and is the explicit download consent. The separate download Confirm step is removed, including keyboard-only/hidden versions; opening readiness/help, Recheck, Tool entry, Generate, and HEAD do not become consent.
- [ ] Starting/queued feedback and a named indeterminate progressbar appear and are announced before awaiting persistence, storage estimates, worker response, or network. Duplicate submission is prevented immediately, and focus is not stranded when controls change.
- [ ] Real queued/downloading/verifying/paused/interrupted/error/completed states replace provisional feedback. Known totals use actual bytes; unknown totals remain indeterminate; completion cannot become Ready before both components verify.
- [ ] A changed release cannot reuse the gesture for a different advertised size/release: reject without transferring the replacement body, refresh disclosure, and require another activation. Do not silently auto-retry the new release.
- [ ] Preserve persistence and quota handling, target-specific unknown-space attempts, existing worker release checks, atomic promotion, coordinated transfer deduplication, safe checkpoints/resumption, and installed-release repair. Failures leave personal data and the previous usable snapshot intact.
- [ ] Pause/retry remains available appropriately; pending feedback settles on refusal, cancellation, success, or failure. Ordinary refresh progress preserves truthful Ready for a verified old snapshot, while a failed refresh shows Error with that snapshot still usable.
- [ ] Collection removal and personal-data replacement still require separate destructive confirmation; reload/rollback still obey checkpoint, active-work, multi-tab, and compatibility safeguards.
- [ ] Browser tests exercise one activation, deliberately delayed pre-transfer work, repeated taps/concurrent tabs, unknown totals, metadata race/no unconsented body, missing size, quota/integrity/network failure, pause/resume, and successful verified completion. Adapt existing two-step helpers without dropping consent assertions.
- [ ] Tests cover visible/accessibly associated size/policy, focus and stage/error announcements, narrow layouts in both Themes, zero implicit transfer, and old content/personal work after failure.

**Demo:** Open with a tiny deterministic release and delayed worker response. One tap immediately shows queued progress, then real transfer/verification, then verified status. Change metadata before command handling to demonstrate refusal and fresh required consent without a replacement-body request.

## 03: Contextual help and advanced actions

**What to build:** Players can understand each action using accessible adjacent information controls, inspect advanced diagnostics only when needed, and perform targeted recovery without accidentally removing collections or personal work.

**Blocked by:** 01 — Status and layout (defines normal/Advanced placement and recovery shortcuts).

**Status:** needs-triage

### Acceptance criteria

- [ ] Routine and applicable advanced actions have adjacent clickable information buttons with specific accessible names, including Download, Recheck, pause/retry, Tool/collection repair, update checking, removal, safe reload/rollback, and personal backup.
- [ ] Click/tap, Enter, and Space open inline help with exposed expanded/controlled relationships. Help is not hover-only, keeps focus on its trigger, and never performs the neighboring operation or starts a transfer.
- [ ] Help concisely explains purpose, network effects, affected/preserved data, and important limitations. Download explains staging/eviction; Recheck is local-only; update checking may refresh after consent; collection removal is not personal-data deletion.
- [ ] Advanced stays collapsed on new openings, exposes accurate resource/sample/recency/storage diagnostics and applicable maintenance controls, and hides its inline help when collapsed. Progress and essential error recovery remain outside it.
- [ ] Storage text distinguishes estimates from free disk space and persistence from eviction immunity; diagnostics/long identifiers wrap without crowding the normal panel.
- [ ] Targeted repair, update checking, confirmed removal, safe activation/rollback, and backup access retain their existing worker/availability guards. Failed operations give brief safe recovery and preserve working Suite resources, snapshots, and personal data; no blanket origin clearing is suggested.
- [ ] Collection removal retains its separate confirmation/cancel journey, preserves personal work and pinned readers, and clears automatic eligibility only on confirmed removal. Personal-data replacement remains separately confirmed; reload/rollback still respect existing transition gates.
- [ ] Browser tests use names/roles to cover every applicable help action, keyboard/touch activation without side effects, exposed disclosure state, Advanced reopening defaults, focus traversal/return, progress/error announcements, and recovery shortcuts.
- [ ] Tests check 320 CSS pixels plus existing phone/desktop coverage in both Themes, including long help/diagnostics, minimum touch target sizes, contrast, no horizontal overflow, and destructive cancellation with no data mutation.
- [ ] If delivered before 02, help remains compatible with the existing download confirmation; 02 retains it when introducing one-tap consent. No dependency on 02 or fourth integration/testing ticket is needed.

**Demo:** On a narrow screen, reveal help beside Download without downloading, expand Advanced for local diagnostics, explain targeted repair and removal, then cancel removal and verify unchanged personal work and installed data.

## Approval checkpoint

Approved by project owner on 2026-12-26: the assembled-Suite browser seam, exactly three slices, and 02/03 each depending only on 01. All three are recorded and resolved under [issues/](issues/). Local implementation and isolated fixture tests are complete; see [actual outcomes](implementation.md). No commits, external publication, tunnel/live-server changes or deployments were performed.
