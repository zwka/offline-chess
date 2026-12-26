# Offline status UI

Status: resolved — local implementation and automated verification complete; see [delivery evidence](implementation.md)
Approval: project owner approved all three tickets, the browser seam and blocking edges on 2026-12-26.
Scope: local source implementation and isolated-copy fixture tests authorized. Slack waived; no external action authorized. The documentation-only limitations below describe the original drafting stage and are superseded by this approval for local implementation.

## Problem Statement

The current status button reports Tool readiness alone, which can suggest complete offline preparation when the full Puzzle Collection is not verified locally. The dialog mixes routine actions with resource paths, storage accounting, timestamps, and maintenance actions. Downloading also requires an extra confirmation after choosing Download, delaying visible feedback.

Players need a conservative answer about complete Offline Readiness, a small actionable panel, informed one-tap downloading, and help beside unfamiliar actions without losing access to advanced recovery or sacrificing working data.

## Solution

Use the same combined status on the Landing Page and every Tool, in both the main button and dialog: red **Not ready**, green **Ready**, or orange **Error**. Required Tool resources and the full Puzzle Collection remain separately explained, so “Not ready” does not imply that usable Tools or sample generation are blocked.

Keep the normal panel minimal: combined status, two brief component summaries, the relevant primary action, concise progress or recovery feedback, Recheck, a collapsed **Advanced** disclosure, and Close. Place accessible clickable information controls beside actions. Put detailed diagnostics and uncommon maintenance actions inside Advanced.

Show **Download full collection — {dynamic size}** with **Automatic updates may use mobile data.** as one short adjacent line before activation. One activation is the explicit consent and immediately shows progress; it replaces only the separate download confirmation, not release-bound consent or destructive confirmations.

## User Stories

1. As a player, I want the button and dialog to agree, so that opening details does not change the meaning of readiness.
2. As a player, I want Not ready when either required Tool resources or the full collection is unverified, so that I do not mistake partial preparation for complete offline access.
3. As a player, I want Ready only after both components verify locally, so that connectivity or registration alone cannot reassure me.
4. As a player, I want usable Tools and the sample identified separately, so that a missing full collection does not prevent useful work.
5. As a player, I want an Error with a brief safe next step, so that recovery does not require understanding resource internals.
6. As a player, I want a failed replacement to preserve the working Suite, snapshot, and personal work, so that an update failure does not become data loss.
7. As a mobile player, I want a minimal panel, so that the next useful action is visible without scrolling through diagnostics.
8. As a player, I want Advanced collapsed initially, so that uncommon actions do not compete with routine preparation.
9. As a player, I want diagnostics and maintenance actions still available, so that simplification does not remove recovery capabilities.
10. As a player, I want help beside each action, so that I can understand its purpose and effects before using it.
11. As a keyboard or touch user, I want help that opens by activation rather than hover alone, so that I can access the same explanations.
12. As a screen-reader user, I want meaningful names for actions, help, status, and progress, so that icons and color are not my only cues.
13. As a player, I want the actual advertised download size before activation, so that I can decide whether to use my current connection.
14. As a player, I want the mobile-data update policy next to Download, so that consenting does not hide later bandwidth use.
15. As a player, I want one informed tap to begin downloading, so that a redundant confirmation does not interrupt preparation.
16. As a player, I want feedback before a worker or storage operation finishes, so that I know my tap was received.
17. As a player, I want true download and verification stages, so that a completed transfer is not mistaken for a verified collection.
18. As a player, I want consent bound to the release and size I saw, so that a metadata change cannot silently authorize a different download.
19. As a player, I want repeated taps and multiple tabs to share work, so that I do not duplicate a large transfer.
20. As a player, I want pause and retry to preserve safe checkpoints, so that interruptions do not discard useful progress.
21. As a player, I want a separate confirmation before collection removal, so that one-tap downloading does not make destructive actions immediate.
22. As a player, I want local checks and help to avoid starting downloads, so that inspecting readiness has no hidden bandwidth cost.
23. As a player on a narrow phone, I want controls, size labels, and recovery text to fit, so that status remains usable in either Theme.
24. As a returning player, I want eviction and verification failures to invalidate old reassurance, so that a previous success is not a permanent promise.
25. As a player, I want backup and safe update actions to retain their safeguards, so that visual cleanup cannot discard Saved Activities or personal history.

## Implementation Decisions

### Combined status contract

The shared readiness presentation derives one headline for both the main button and dialog from the existing independent Tool verification, collection availability, and operation/error results. It does not redefine the worker's Tool-only readiness result or existing verification event contract.

Apply this precedence:

| Condition | Main button | Dialog headline and feedback |
| --- | --- | --- |
| A relevant current verification, download, repair, metadata-check, or Suite update operation fails | **Offline status: Error**, orange | **Error**, orange; brief cause, safe recovery, and what remains usable |
| No current error; required Tool resources and a full compatible Verified Collection Snapshot both verify locally | **Offline status: Ready**, green | **Ready**, green; brief component summaries |
| No current error; either component is missing, incomplete, incompatible, unavailable, or not yet verified | **Offline status: Not ready**, red | **Not ready**, red; identify the missing assurance and appropriate action |

- Initial verification uses Not ready with a subordinate “Checking…” message, never a premature green state. An unresolved verification cannot establish Ready. Do not introduce an additional reassuring headline for connectivity or sample-only availability.
- Tools verified with no full snapshot is red Not ready in both places, while the component summary says the Tools/sample remain usable. Full snapshot verified with missing Tool resources is also red Not ready. Neither headline disables otherwise usable Tools.
- Unsupported verification/no controlling worker without an actual operation failure is Not ready with a brief explanation. A thrown storage read, timeout, failed install, or failed transfer is Error, not “empty” successful storage.
- A newer release is not required for Ready if a compatible local snapshot remains verified. Ordinary refresh progress or a user-requested pause does not invalidate that snapshot. A failed replacement is orange Error even when both local components remain usable; retain and explain that usability.
- Keep an unresolved failure visible through unrelated progress messages or routine successful local checks. Clear it when the relevant retry/recovery succeeds or fresh authoritative evidence establishes that the failure no longer applies; do not permanently replay obsolete job failures.
- Update both headlines from the same presentation decision, including collection-only progress/status updates. Ignore stale asynchronous results that could overwrite a newer operation or release.
- Keep local checking distinct from repair, metadata checking, transfer, and full integrity verification. Preserve current recheck triggers and eviction caveats; do not rehash the entire full collection on each UI refresh.

### Minimal panel and contextual help

- The normal view contains the combined headline; short **Tools** and **Full collection** rows; the appropriate primary setup/retry/recovery action; active progress or brief actionable error; Recheck; Advanced; and Close. Connectivity may be a short secondary fact but never substitutes for verification.
- When the first full collection can be downloaded, its visible button label contains **Download full collection** and the current human-readable transfer size. Derive size from the disclosed release descriptor, not a hard-coded production estimate; retain enough precision to avoid a misleading zero-size tiny fixture.
- Keep **Automatic updates may use mobile data.** as one concise adjacent text line, visible before activation and programmatically associated with Download. Allow natural wrapping on narrow screens rather than forcing horizontal overflow.
- Advanced is collapsed whenever the dialog is newly opened. Opening/closing it is a disclosure only, not a network or destructive action. Progress and urgent recovery must not depend on expanding it.
- Advanced retains required-resource counts/missing paths, sample details, local/integrity/metadata recency, approximate usage/quota, persistence, active/retained/staged costs and candidate/safety demand. Keep long paths and IDs wrappable; distinguish estimates from exact free space.
- Advanced retains targeted Tool repair, installed-collection repair, explicit collection update checking, collection removal, safe Suite update activation, compatible rollback, and personal backup access. Preserve existing availability conditions. Surface an appropriate safe shortcut outside Advanced when needed for an error; do not hide the only recovery action.
- Provide an adjacent information button for each actionable operation, including advanced operations and Download, Recheck, pause/retry, repair, update checking, removal, reload/rollback, and backup. Use specific accessible names such as “About Download full collection” and “About Repair required resources”; “i” alone is insufficient.
- Help opens inline by click/tap, Enter, or Space, exposes expanded/controlled relationships, and is not hover-only. Its activation never activates the neighboring action. Keep focus on its trigger; collapsing Advanced hides its help with it. This avoids nesting another modal inside the readiness dialog.
- Keep help short: explain the action's purpose, whether it accesses the network, what data it affects/preserves, and any important limitation. Download help explains temporary staging space and eviction risk; Recheck explains local-only checking; repair explains targeted fetching; update checking explains possible automatic refresh after consent; removal distinguishes collections from personal data.
- Normal text/error guidance is brief; technical details remain available in Advanced. Never recommend clearing all browser data.

### Informed one-tap download and immediate progress

- Capture the exact descriptor/release represented by the visible size disclosure at activation. Treat that gesture as the explicit first-download approval through the existing release-scoped worker command; do not turn opening the panel, help, Recheck, Tool entry, HEAD, or Generate into approval.
- Immediately display and announce a queued/starting state and a named progress indicator before awaiting persistence, storage estimates, worker replies, or network bytes. Indeterminate progress is honest until totals/bytes are known; do not fake a percentage or claim transfer has begun before it has.
- Remove the secondary download confirmation from the future flow. Do not leave an invisible or keyboard-only Confirm step. Persistence/storage failures must leave readable feedback rather than a stalled busy state.
- If the descriptor is missing, invalid, or has no trustworthy size, do not offer an apparently informed actionable download. Explain how to check metadata. If the worker sees a different release from the disclosed one, transfer no replacement body: explain the change, refresh the size/disclosure, and require a fresh activation. Never automatically retry against the new release with the old gesture.
- Preserve existing preflight, persistence outcomes, release-specific unknown-space attempts, atomic verification/promotion, coordinator/deduplication, validated resume/restart, and installed-release repair. No storage schema or worker lifecycle redesign is proposed.
- Prevent duplicate submissions immediately; keep pause accessible once a cancellable worker job exists. Repeated activation or concurrent tabs must not create duplicate transfers. Pending progress must resolve on success, refusal, cancellation, or error.
- Display queued/starting, downloading, verifying, paused/interrupted, failure, and completion appropriately. Known totals show real bytes/proportion; unknown totals stay indeterminate. Announce stage changes and errors politely, not every byte update.
- A first download stays Not ready until a full snapshot and required Tool resources verify. Completion alone is not Ready. A refresh retains the previously verified snapshot and can remain Ready during progress; a failure takes Error precedence.
- Preserve confirmed collection removal and destructive personal-data replacement. Preserve checkpointing, active-work refusal, multi-tab coordination, and compatibility gates on reload/rollback. One-tap download is not permission to bypass any of these safeguards.

### Accessibility and mobile

- Keep the named native readiness dialog, contained keyboard traversal, visible focus, Escape/Close dismissal, and focus return to the opener. Busy/hidden controls must not strand focus; use a stable progress/status or relevant available control when replacing the activated button.
- Communicate state with readable words as well as color. Use distinguishable red/green/orange states with adequate contrast in both Themes; errors also include a short recovery instruction.
- Preserve named progressbar semantics, meaningful action/help names, disclosure state, and appropriately scoped live status/error announcements. Associate download size and policy with the action for assistive technology.
- Support 320 CSS-pixel width and existing phone emulation, normal text wrapping, touch targets at least 44 by 44 CSS pixels, and no horizontal document/dialog overflow. Allow vertical scrolling without hiding Close or making focus unreachable.

## Testing Decisions

- Proposed primary seam: existing assembled-Suite Playwright journeys through visible controls, accessible roles/names, real root-worker messaging, and browser storage/network boundaries. Reuse this highest existing seam; no new production test API, framework, schema, or separate low-level test seam is required.
- Seam confirmation remains part of draft approval, not a reason to run a build or open another interview now. The owner requested tests and narrow/accessibility coverage; this draft specifies them without claiming approval of execution.
- Prior art: the existing required-resource/full-index readiness, verified-collection consent/progress/failure/recovery, Suite update, personal-backup destructive-confirmation, and keyboard/narrow-screen accessibility browser journeys. Existing desktop Chromium and Pixel emulation use deterministic tiny releases; never transfer the production full collection for these tests.
- Assert player-visible results and preserved content, not private DOM structure, exact internal cache names, or implementation state. Test both headline locations together and retain independent component assertions.
- Status matrix: neither verified; only Tools verified; only full snapshot verified; both verified; initial checking; unsupported verification; missing/evicted bytes; incompatible local collection; newer candidate while old compatible snapshot is available; failed first install; failed verification/storage read; failed download/repair/update with a usable previous version.
- Assert red Not ready, green Ready, and orange Error with readable names and recovery. Include collection-only events, out-of-order checks, error persistence across unrelated successful checks, and clearing after relevant recovery. A fresh successful check must not suppress an unresolved failed replacement.
- Prove a minimal normal view and Advanced initially collapsed on every new opening. Expanding it reveals diagnostics and all applicable existing actions; normal progress/recovery stays visible while it is collapsed. Recheck/help/disclosure cause no new full-body transfer, separately from already consented automatic refresh.
- One-tap journey: visible descriptor-derived size and exact mobile-data line precede activation; a single activation shows starting feedback before a deliberately delayed persistence/worker response; no Confirm download step remains; worker stages drive honest progress; successful verification changes both headlines. Test unknown totals, refusal, pause/retry, interruption/resume, rapid repeat activation, and concurrent tabs.
- Race journey: change advertised metadata between display and worker handling; assert zero new-release body requests using old consent, updated disclosure, and a fresh required activation. Also test unavailable metadata/size, integrity failure, quota failure, and a failed refresh retaining usable old content and personal work.
- Help journey: every applicable action has uniquely named adjacent help; pointer, touch, and keyboard reveal it without performing the action; expanded state and descriptions are exposed. Check Tab/Shift+Tab containment, focus visibility/return, Escape/Close, and progress/stage/error announcements.
- Check both Themes at 320 CSS pixels and existing phone/desktop sizes: long size labels, errors, resource paths, help, Advanced, progress, and destructive confirmation fit without horizontal overflow. Assert touch target dimensions, accessible names/descriptions, and state contrast.
- Regression journeys preserve confirmed removal/cancel behavior, personal backup/replace safeguards, safe reload/rollback gates, existing sample/Tool usability, and personal data/active snapshot after failed transfer or repair.
- Future delivery should record physical-device and assistive-technology checks separately from emulation. Existing pending mobile/storage release validation is not resolved by this UI spec. No runtime tests or builds are executed in this documentation task.

## Out of Scope

- Runtime, CSS, test, build, tunnel, hosting, dependency, worker-protocol, or storage edits in this task; commits, index/branch changes, external trackers, Slack, deployment, or other external actions.
- Publishing implementation issues or marking these drafts ready-for-agent before owner approval.
- Mandatory full-collection precaching, implicit first download, Wi-Fi-only policy, changing independent collection updates, or guaranteed closed-app background completion.
- Clearing origin storage, deleting personal work as recovery, relaxing destructive confirmations, or changing chess/Tool behavior.
- Reimplementing collection verification, chunking, transfer coordination, backup formats, or broader PWA work already tracked separately.
- Screenshots, generated mockups, new design frameworks, broad navigation/layout redesigns, or claims of delivered/physical-device-certified behavior.

## Further Notes

- The confirmed choices close the design frontier for this documentation pass: joint status in both locations; strict verification; orange actionable errors preserving data; minimal panel; collapsed Advanced; clickable accessible contextual help; dynamic size/mobile-data disclosure; one-tap immediate progress with preserved release and destructive safeguards; narrow mobile/accessibility tests; exactly three tickets.
- Installed grill-with-docs guidance was applied through grilling and domain-modeling. The glossary now distinguishes combined Offline Readiness from Tool usability; ADR-0003 records the deliberate boundary and consent-presentation trade-offs. Reversible layout/help details remain here rather than creating more ADRs.
- The current implementation still has a Tool-only headline and a separate download confirmation. This spec intentionally changes those presentations without claiming that current runtime code already matches.
- Installed to-spec then to-tickets were used for synthesis and vertical slices. The owner's explicit local-only, approval-pending instructions override automatic publication and ready-for-agent defaults. Slack is waived. Existing runtime changes and earlier specs/issues remain untouched.
- Proposed three-ticket delivery: **01 Status and layout** (no blockers), **02 One-tap progress** (blocked by 01), **03 Contextual help and advanced actions** (blocked by 01, not 02). Each includes browser acceptance coverage; no horizontal test-only ticket or additional prefactoring ticket is proposed.
- Approval gate: review the proposed browser seam, three-ticket granularity, and blocking edges before publishing one file per issue. No issues are created by this task, and design confirmation is not implementation authorization.
