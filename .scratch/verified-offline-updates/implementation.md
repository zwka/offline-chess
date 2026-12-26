# Verified offline updates — local implementation record

## Authority and workflow

project owner approved the spec and all 13 tickets for local implementation; Slack waived. The installed `implement-spec` was read. Work was performed sequentially in this working tree without commits, staging/index/branch operations, worktrees, subagents/other models, publication, deployment, external services, or private-device access. Existing `GLOSSARY.md`, ADR-0001 and draft ADR-0002 edits were preserved rather than replaced.

The approved assembled-Suite Playwright seam was used, with deterministic local content. The initial delivery below left all tickets open. The **2026-12-26 continuation** at the end supersedes its outstanding-local-work list; physical evidence remains separate.

## Initial delivery map (historical; see continuation)

| Ticket | Local behavior | Remaining acceptance / implementation |
| --- | --- | --- |
| 01 | Atomic required-resource verification/install, selected-build serving, checkpointed reload, previous-version schema gate, repair | Interrupted/post-activation/staging-retirement fault matrix |
| 02 | Explicit full download, sample fallback, independent verified staged chunks/pointer, generation pin | Full descriptor/compatibility/commit/removal matrix; integrity boundary documented |
| 03 | Recognized legacy adoption against authoritative bytes, no body redownload, originals preserved | Complete offline/invalid/quota/crash legacy matrix |
| 04 | Persistence request/outcome, headroom/safety allowance, quota-safe staging, confirmed removal, pinned retirement | Full readiness storage inventory and actual write-failure/API-outcome matrix |
| 05 | Installed-only daily foreground/reconnect refresh on any connection, backoff, cancellation deferral | Schedule/cancel/incompatibility and lifecycle/pinning matrix |
| 06 | Origin writer lock, durable hashed checkpoints, validated Range resume/restart, progress/cancel | Representative physical memory/storage/hosting evaluation; terminated-owner tests |
| 07 | Five-surface readiness, independent statuses, explicit repair/update/remove/backup actions | Richer storage/recency/action presentation; manual accessibility |
| 08 | All-Tool private local archive with schema/integrity/relationship validation and live-tab refusal | Exhaustive populated inventories and read/download failure matrix; automatic live-client checkpoint collection |
| 09 | Reader byte/source graph merge/remapping, duplicates/alternatives, recovery barrier | Metadata/deep-study/conflicting-source/version discoverability matrix |
| 10 | Generator output and paused Blind Chess/Attempt merge; retained alternative activation | All-six-drill backup conflicts, Attempt relinking; integrated retained Handoff activation |
| 11 | Trainer graph merge, same-ID divergent active Run retention on copied sets; shared recovery | Full cross-Tool context activation, re-edited conflict handling, committed-phase crash matrix |
| 12 | Default merge, selected replacement counts and separate confirmation/pre-export, mandatory journal | Full missing/empty/quota/context combinations and committed-phase recovery |
| 13 | Desktop/Pixel automation with actual workers/storage and tiny fixtures | Android/iOS physical, assistive technology, representative mobile measurements |

## Initial test record (preserved)

- `npm run test:cli`: **10 passed, 0 failed**.
- Initial browser attempt could not launch because bundled Playwright Chromium was absent. Used `OFFLINE_CHESS_BROWSER_CHANNEL=chrome` with installed Chrome and isolated temporary profiles; no browser was downloaded.
- Focused red/green runs caught failed-install activation, query-string gzip detection, async startup/file-selection races, HEAD error-body handling, and asynchronous worker-fixture/navigation assumptions. Changes and tests were revised rather than treating failures as passes.
- Intermediate focused runs: **26/26** new baseline cases passed; a larger readiness/backup/Reader run had **102 passed / 2 failed** (HEAD error bodies), followed by **26/26** collection/resume/refresh cases passing after that fix.
- A broad legacy regression run was stopped after discovering a service-worker-disabled test could request the checkout's **locally served** production collection. No external collection was fetched, but this violated the intended tiny-fixture scope; do not claim zero historical local production-body requests. The assembled Generator now refuses that fallback without a controller, and Playwright's server build always substitutes the tiny sample even with workers disabled.
- The first completed broad desktop/Pixel run: **358 passed / 10 failed (368 total)**. Failures covered same-URL worker-update fixture routing, backup navigation synchronization, the new safe IndexedDB recovery gate's changed error contract, and a mobile-hidden retry count.
- The next broad run: **363 passed / 5 failed**. Remaining failures were reload/image-decoding synchronization and the recovery fallback's missing brand heading. After fixes, the targeted PWA/update/Trainer regression run passed **42/42**.
- `OFFLINE_CHESS_BROWSER_CHANNEL=chrome npm run test:e2e -- --workers=4`: **368 passed, 0 failed**, desktop plus Pixel 7 emulation, **4.7 minutes**.
- Final review then bound download confirmation to the exact release/size disclosed rather than mutable latest metadata. `OFFLINE_CHESS_BROWSER_CHANNEL=chrome npm run test:e2e -- tests/e2e/verified-collections.spec.ts tests/e2e/verified-updates.spec.ts tests/e2e/suite-personal-backup.spec.ts --workers=4`: **50 passed, 0 failed**, including both new consent-race cases, **49.7 seconds**. The 368-case full run preceded this last focused change; do not describe it as a subsequent 370-case full run.
- Final `git diff --check`: clean. Builds succeeded as part of these Playwright runs. Existing Vite `/identity/identity.css` build-time warnings remained; assembled readiness/offline journeys verified the served resource.

Environment: macOS, Node **v26.15.1**, installed Google Chrome **158.0.8127.37**, Playwright **1.64.0**. Browser profiles were isolated test profiles, not the user's personal Chrome profile. The repo pins Node 24.11.1; this session did not install or validate that exact Node version.

## Integrity, delivery and storage decisions

The deployment uses an immutable monolithic gzip URL; local storage uses bounded (at most 1 MiB) Blob chunks. The trusted descriptor binds ordered standard SHA-256 chunk hashes to whole-payload release identity. Native Web Crypto checks actual chunks; the browser does not buffer/recompute a single whole-payload hash. Format/count validation streams before atomic pointer promotion. This is existing SHA-256 integrity engineering, not a new security scheme.

One body request is normal; supported interruption adds a ranged request, while bad identity restarts. Old+candidate payload demand is approximately 2× payload size before unreferenced retirement, plus metadata and a safety allowance; descriptor overhead is approximately 100 bytes/MiB. Tiny 512-byte-checkpoint fixtures prove resume identity behavior, not production throughput or physical mobile memory. Separate network chunk URLs have not been justified by measurements; that evaluation remains open.

Personal backup is limited to 100 MiB of JSON with explicit expansion/depth/node bounds. Ordinary export/restore requires other Tool tabs to be saved/closed; the continuation adds an explicitly chosen live-client checkpoint/paused-cover-page export. A checksummed pre/post journal and pre-entry lock gate recover before exposing Tools. Incoming Handoff/solution context is not replayed automatically; integrated explicit recovery is now delivered.

## Local review

The working diff and newly created modules were reviewed against the spec and root/Tool instructions without delegation. No new root runtime framework or remote service was introduced. Existing Source App import/export/scoring rules are retained. Spec omissions are listed above and in each ticket rather than closed optimistically.

Review fixes included preventing unconsented no-controller fallback, immutable release URLs, protecting active same-release layouts, hashing only bounded chunks, lazy Blob-size readiness checks, coalescing progress without rehashing every Tool resource per chunk, journal integrity checks, reference validation, and coordinating transitions against personal restore.

Final review included newly created/untracked modules as well as tracked diffs. Existing glossary/ADR user changes were not edited. No commits or index/branch mutations were performed.

### Standards axis

No new documented hard-standard violation was identified. Potential follow-up maintainability concerns: the backup adapter deliberately knows each Tool's versioned store shape, and the transfer/restore coordinators are large modules. Keep those schema boundaries synchronized and split them only along tested public seams; do not replace independent Tool stores to reduce apparent duplication.

### Spec axis

At the end of the initial delivery, the outstanding requirements in the delivery map were real, not waived by passing tests. The continuation below records subsequent delivery and acceptance; the earlier results must not be treated as evidence for later fixes.

## Physical-device gaps

No Android/iOS device, private browser profile or personal device store was accessed. Installed-PWA installation, actual cellular refresh, airplane-mode cold launch, OS termination/resume, pressure eviction/persistence, local file save/picker restore and manual screen-reader behavior are all **unverified release checks**, not passes. Pixel 7 Chromium emulation does not establish iOS parity.

## 2026-12-26 continuation — local acceptance closure

### Delivered changes

- **Integrated retained contexts:** separately confirmed Handoff recovery imports a complete Puzzle Set into Trainer's Library, preserving conflicts without enqueueing transport, creating a Run or starting a clock. A dedicated recovery entry also suppresses consumption of an unrelated native Handoff that was already pending; the regression retains that inbox exactly. Retained Puzzle Solution Study rechecks its remapped Run/Puzzle and solved/revealed gate, retains the displaced context, and explicitly opens Reader without changing ordinary PGN study. Restore itself still does neither.
- **Nested conflict recovery:** deterministic next-copy identities preserve re-edited Trainer sets/Runs and Attempts rather than rejecting or overwriting them. Incoming Runs are rebuilt from the incoming graph, not an edited retained set. Finished Blind Chess activities and nested alternatives relink to retained Attempts. Same-name Reader sources have distinct visible/accessibility version labels; deep variation/orientation alternatives can be explicitly activated.
- **Consistent live-client export:** an additional explicit Pause open Tools and export action checkpoints clients, waits for their shared leases to end, and switches them to passive cover pages. A named Tool checkpoint failure or timeout refuses the whole export. Cover pages contain no live Tool code; returning is explicit and normal Resume rules apply. Ordinary export/restore still refuse live clients.
- **Storage and recency:** readiness shows origin estimates, persistence outcome, active/retained/staged costs, target demand and safety allowance, local-entry check time, full integrity verification time and metadata-check time. Unknown estimates are explained, not treated as unlimited space. Stage/error announcements are separate from byte progress and a named progressbar.
- **Failure handling:** collection promotion and removal metadata changes abort/commit atomically; explicit Check can resume a cancelled job while automatic reconnect respects deferral. Rejected Range bodies are cancelled before restart. Failed never-complete Suite staging is narrowly removed. Journal phases/selection coverage are validated before recovery writes; committed recovery/cleanup does not falsely claim rollback. Corrupt journals continue to block Tool entry without clearing data. Shared Theme read errors leave backup controls usable and produce a named export failure.
- **Accessibility:** shared modal traversal wraps at both ends, native Escape/focus restoration is preserved, destructive dialogs have descriptions and safe default focus, errors close modal covers before focusing their message, invalid previews cannot apply, and restored Theme is reflected immediately.

### Additional automated evidence

All browser runs use `OFFLINE_CHESS_BROWSER_CHANNEL=chrome`, isolated test profiles and the Playwright server's `OFFLINE_CHESS_TEST_FIXTURES=1` build. Early runs used four workers; final runs/default configuration use two to bound storage-heavy browser concurrency. No production collection was transferred in this continuation. No external service, device, commit, staging/index operation, branch operation, delegation or deployment was used.

1. First expanded backup/collection run: **54 passed / 2 failed (56)**. The Handoff fixture incorrectly used the demo's pre-normalized hash; the Tool correctly refused export. Fixed the fixture to compute the established content hash.
2. Expanded update/collection/backup run: **114 passed / 2 failed (116)**. Tests assumed IndexedDB ordering for imported Runs and raced backup-page startup access. Fixed identity-based selection and startup synchronization; no data-preservation failure was hidden.
3. Expanded run with forced worker termination, legacy failures, six drills and Reader metadata: **132 passed / 0 failed**, **1.1 min**.
4. Run with keyboard/modal checks and additional journal/checkpoint failures: **144 passed / 4 failed (148)**. Modal traversal reached the browser-chrome boundary instead of wrapping. Added the shared keyboard wrap rather than weakening the test.
5. Subsequent focused run with populated four-Tool archive and legacy pre/post-commit worker termination: **154 passed / 0 failed**, **1.2 min**.
6. `npm run test:cli`: **10 passed / 0 failed**.
7. Focused run including Theme reflection and bounded backoff: **156 passed / 0 failed**, **1.3 min**.
8. After narrowly reclaiming owned orphan staging before preflight, the 158-case run had **157 passed / 1 mobile update/rollback timeout**, **2.0 min**. Five traced repeats of that exact mobile journey passed. A subsequent traced run under concurrent CLI load hit a 5-second install expectation and the reload wait, then the shell's explicit 120-second background deadline terminated that incomplete run; it is not a full result. Its orphaned preview process was identified by PID/parent/start time and only that owned process chain was stopped. One rerun correctly refused the occupied port instead of reusing it.
9. Update tests now allow a 60-second whole-journey budget and 30-second install verification, with an explicit asserted active/previous Suite pointer after reload. No data-preservation assertion or browser failure was removed. Final runs are isolated from concurrent CLI load.
10. Final CLI rerun after runtime fixes: **10 passed / 0 failed**. Nine delivered JavaScript modules also passed `node --check`.
11. The traced diagnostic rerun finished **157 passed / 1 failed (158)**, **5.8 min**. The added pointer assertion established that the fixture had selected the original build with `previous: null`, not lost a committed previous version. The fixture originally pinned its script URL only in the main tab; late registrations and Chromium's unrouted same-URL update check could substitute the server's original worker. Origin-wide URL pinning alone was insufficient: a further run had **156 passed / 2 failed (158)**, **5.6 min**, including that same worker selection and a 5-second readiness expectation.
12. Fixed the test boundary to initialize every context tab, retain one origin-wide selected immutable fixture URL, and reuse an already installing/waiting/active registration for that URL instead of triggering an unrouted same-URL recheck. The regression deliberately registers again from the second Tool tab and asserts both chosen script URL and active/previous cache pointers. The accessibility journey now uses the established 30-second installation-readiness bound.
13. **Post-fix focused:** `OFFLINE_CHESS_BROWSER_CHANNEL=chrome npm run test:e2e -- tests/e2e/verified-updates.spec.ts tests/e2e/verified-accessibility.spec.ts --workers=2` — **16 passed / 0 failed**, **44.3 s**, both desktop and Pixel. These retain the state assertions and deliberate late-registration regression; no retry/skip hid the failure.
14. An intermediate full run, started before the last recovery guards, finished **467 passed / 11 failed (478)**, **12.8 min**, at four workers. It exposed four narrow-screen heading/focus failures, two stale install-fault injections (the install catch changed their exact replacement seam), two remaining worker-fixture selection races, and three 30-second persisted-profile journey timeouts under that concurrency. This was not treated as a final pass.
15. Fixed readiness initial focus/scroll to keep its heading in view, updated and exercised the actual install fault seam, and moved replacement worker bytes to uniquely named immutable files served by the local fixture server. Native worker rechecks now retrieve the selected fixture's real bytes, not an unrouted `/sw.js` response. These generated worker files are explicitly outside the deployment-resource inventory; no required deployment file is omitted from the precache assertion.
16. Final review added dedicated recovery entry handling for an unrelated pending Handoff, journal selection-coverage validation and a shared-Theme read-failure fallback. The expanded two-worker run passed **196 / 198**, **2.0 min**; only the test-created worker-file inventory filter was in the wrong enumeration helper. Corrected that helper without weakening required-resource checks.
17. **Final CLI after runtime fixes:** `npm run test:cli` — **10 passed / 0 failed**, **9.25 s**.
18. **Final focused after all fixes:** `OFFLINE_CHESS_BROWSER_CHANNEL=chrome npm run test:e2e -- tests/e2e/suite-personal-backup.spec.ts tests/e2e/verified-collections.spec.ts tests/e2e/verified-updates.spec.ts tests/e2e/verified-accessibility.spec.ts tests/e2e/offline-readiness.spec.ts tests/e2e/pwa-offline.spec.ts tests/e2e/full-index-readiness.spec.ts --workers=2` — **198 passed / 0 failed**, **2.4 min**, desktop plus Pixel emulation.
19. **Final full after all fixes:** `OFFLINE_CHESS_BROWSER_CHANNEL=chrome npm run test:e2e -- --workers=2` — **482 passed / 0 failed**, **7.5 min**, desktop plus Pixel emulation. No skip/retry was used to obtain this pass. This run includes the pending-Handoff preservation, corrupt journal-selection refusal, shared-Theme read failure, viewport focus, immutable worker fixtures and every existing Tool regression.
20. Post-run review: **`git diff --check` clean**, **9/9 JavaScript syntax checks passed**, and final `git status --short` shows only unstaged/untracked work. Previously present glossary/ADR and implementation work was preserved; no commits, branch/index changes, external actions or destructive file cleanup were performed.

Focused/full counts overlap and are not additive. The 482-case final full run follows the last runtime/test fixes; earlier 368/370/478-case results do not establish that. Final review also prevents unchanged live collection summaries from being replaced on every byte-progress notification, avoiding repeated screen-reader announcements. Existing Vite `/identity/identity.css` build-time warnings remain; the served required resource and offline journeys pass.

### Acceptance evidence by ticket

| Ticket | Evidence / final local scope |
| --- | --- |
| 01 | `verified-updates`, `pwa-offline`, `offline-readiness`: required-byte/install rejection, old offline Tools, multi-tab/vetoed transitions, post-activation failure and compatible rollback, incompatible schema refusal, targeted repair, recorded retirement and legacy-source protection. |
| 02 | `verified-collections`, `full-index-readiness`: explicit release-bound consent, sample/offline generation, exact-size corruption, malformed/incompatible releases, atomic failed promotion, independent snapshots, pins, removal/reconsent. Trusted ordered SHA-256 chunks remain the documented integrity boundary, not an unimplemented whole-response browser hash. |
| 03 | `verified-collections`: offline-known/unknown authority, recognized/unrecognized identities, stale manifest, partial bytes, quota refusal, repeat zero-body adoption and forced termination before pointer commit and after commit/before notification. Original legacy bytes survive. |
| 04 | `verified-collections`: persistence granted/denied/unsupported/unavailable, low/unknown estimates, real injected chunk/pointer write quota failures with the old body still readable, repair, pinned removal and reconsent; readiness inventory is delivered. |
| 05 | `verified-collections`: cellular/unknown connection, installed-only foreground, daily coalescing, bounded failure backoff, stalled cancellation and explicit retry, incompatible metadata, old-snapshot continuity and pinned-release reads through replacement. |
| 06 | Real Chrome worker stop/restart resumes a durable 512-byte checkpoint; concurrency/Range/restart/cancellation cases pass on desktop and Pixel emulation. **Representative physical mobile memory/storage and deployed-host Range measurements remain open**; tiny fixtures cannot close that criterion. |
| 07 | All five entry points, both Themes, local checks/eviction, required/collection repair, separated active/job states, storage/recency, named progress, modal Tab/Escape/focus and narrow layout have automation. Actual assistive-technology behavior remains a release check in 13. |
| 08 | Empty and populated four-Tool exports, original bytes/output/results/time/Attempts/paused drills/context, inventory/exclusions, live checkpoint export and named checkpoint/read/download failures. Download offer is not an external-save claim. |
| 09 | Reader byte/source graph round trip, metadata-only conflict, same-name version discovery, remapped bookmarks and deep variation/orientation alternatives, idempotence, validation/limits and shared journal boundary failures. The historical Reader-only incremental UI has been superseded by all supported section choices. |
| 10 | Six-drill backup round trips, exact generated output, same-ID Attempt/finished-activity relinking, nested alternatives, explicit Handoff content recovery, paused clocks and shared journal/quota/client barriers. |
| 11 | Populated four-Tool export/merge/re-export, same-ID and re-edited active Run retention on separate sets, remapped context activation, no premature solution exposure, scoring/time preservation and committed recovery. Existing per-Tool regressions remain in the final full run. |
| 12 | Merge default, separate destructive confirmation with descriptions/safe focus, pre-export, selected empty/missing sections, unchanged unselected data, no collection storage writes, unknown/quota/journal refusal, all five prepared-write boundaries, committed-marker recovery and post-commit cleanup failure. |
| 13 | Automated desktop/Pixel coverage is delivered. **Physical Android/iOS, manual screen readers, representative mobile measurements and deployment-host checks remain unperformed**, not waived or passed. |

### Precise remaining release work

- **06 / 13:** measure representative full-size mobile peak memory, storage amplification and recovery with the real hosting configuration's Range/ETag behavior. This session deliberately used tiny local fixtures only; the monolithic-resumable network/bounded-local-Blob choice is a correctness-tested implementation, not a physical performance conclusion.
- **13:** Android Chrome installed-PWA installation; real mobile-data refresh; airplane-mode cold launch of all four Tools; OS suspension/termination; storage pressure/eviction/persistence; actual backup file save/picker restore. Record device/OS/browser and outcomes.
- **13:** iOS Safari/Add to Home Screen smoke checks for the same supported lifecycle/file/storage paths, with unsupported behavior called out.
- **13:** actual VoiceOver/TalkBack or equivalent screen-reader testing of readiness, progress/error announcements, replacement and retained-context dialogs. Automated accessible names/descriptions/keyboard checks do not establish assistive-technology usability.
- The local environment still uses Node 26.15.1, not the repo-pinned 24.11.1. No installation or validation of that version was performed.

### Final local review

Reviewed tracked diffs plus every new runtime/worker/validation/fixture module; `git diff --check` is clean. Existing glossary/ADR user edits remain intact. No new root framework, production transfer, account, remote service or broad storage reset was introduced. Suite staging cleanup is limited to never-complete owned builds; collection preflight cleanup is limited to unreferenced owned release/chunk identities and respects pins. Unknown entries and legacy adoption bytes are preserved.

Standards: no new documented hard-standard violation found. The versioned per-Tool backup adapter and shared coordinators remain deliberate schema boundaries, although large; future refactoring must preserve the tested public seams rather than merge Tool stores.

Spec: tickets **01–05 and 07–12** have completed local acceptance Answers/checklists. Tickets **06 and 13** remain in-progress for the precise physical/mobile/hosting/assistive-technology evidence listed above. No physical checks are inferred from the automated suite.

Final outcome: locally achievable behavior and automated acceptance gaps are closed. Final evidence is **CLI 10/10, focused 198/198, full 482/482**. There is no phone, assistive-technology or production-throughput pass hidden in those counts.
