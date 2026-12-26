# Offline status UI — local delivery evidence

Approval: project owner approved all three tickets, existing assembled-Suite browser seam and blocking edges on 2026-12-26. Slack waived.
Status: resolved — local implementation and automated verification complete

## Delivery

- [01 — Status and layout](issues/01-status-and-layout.md): one presentation decision drives both red Not ready / green Ready / orange Error headlines. Separate Tool/full-collection summaries, collapsed Advanced and visible recovery shortcuts preserve independent Tool usability.
- [02 — One-tap progress](issues/02-one-tap-progress.md): descriptor-derived transfer size and associated mobile-data policy precede one release-bound activation. Immediate queued/indeterminate progress precedes persistence, estimates and worker work. No second download confirmation. Existing coordinator, preflight, verification and destructive safeguards remain.
- [03 — Contextual help and advanced actions](issues/03-contextual-help-and-advanced-actions.md): adjacent named inline help for routine, retry, pause, advanced, removal-confirmation and backup actions. Advanced retains detailed diagnostics and guarded maintenance. Keyboard traversal, focus recovery, narrow layouts and both Themes are covered.

Production source changes are limited to `public/offline-status.js`, `public/offline-status.css`, and a narrow `scripts/collection-worker.js` recovery fix: fresh successful metadata may retire an obsolete metadata/withdrawn-candidate failure when the installed snapshot is verified; it cannot dismiss a failed repair of that same release. No worker command or storage schema changed.

## Isolation and preservation

- Original checkout was used only for reads and source/test/documentation edits. Prior extensive uncommitted work was retained, including unrelated Tool, backup and worker implementation.
- Builds and browser tests run only in fresh temporary copies under `<isolated-review-directory>/`, with `.git`, `.offline-chess`, `dist`, dependencies and previous browser artifacts excluded at copy creation. Installed dependencies are symlinked; build outputs belong to the copies.
- Main copy: `repo/`, unused loopback port **57288**. Review copy: `review-repo/`, unused loopback port **65310**. Playwright refuses existing servers and enables `OFFLINE_CHESS_TEST_FIXTURES=1`. Only tiny sample releases are served/transferred.
- No live-server/tunnel commands, original-directory builds/tests, commits, index/branch operations, delegation, Slack, network publication or deployments were performed. CLI tunnel tests use fake executables and fixture listeners, not Cloudflare.
- Root `dist` was fingerprinted before work: 88 files, including SHA-256, byte size and nanosecond modification time. Intermediate and final comparisons were identical. `root-dist-before.json` / `root-dist-after.json` remain in the temporary evidence directory.

## Commands and actual results

All commands below ran in the isolated copies, never the original directory:

```sh
OFFLINE_CHESS_BROWSER_CHANNEL=chrome OFFLINE_CHESS_TEST_PORT=57288 npm run test:e2e -- offline-status-ui.spec.ts verified-collections.spec.ts offline-readiness.spec.ts full-index-readiness.spec.ts verified-accessibility.spec.ts verified-updates.spec.ts
OFFLINE_CHESS_BROWSER_CHANNEL=chrome OFFLINE_CHESS_TEST_PORT=57288 npm run test:e2e
TMPDIR=<temporary-directory> npm run test:cli
```

- Bundled Playwright Chromium was absent. Used already installed Chrome via `OFFLINE_CHESS_BROWSER_CHANNEL=chrome`; no browser install.
- Red/green evidence: the initial combined-status test failed against the Tool-only headline, then passed on desktop/mobile. The one-tap test failed against the old label/confirmation flow, then passed. Inline-help tests failed before controls existed, then passed.
- Initial broad focused run: 70 passed / 54 failed, primarily obsolete substring selectors matching both actions and new help buttons, and collapsed Advanced access. Fixed selectors to exact accessible names and explicitly opened Advanced; retained worker/data assertions.
- Next focused run: 117 passed / 7 failed. Fixed stale Tool-check/collection-result races, retained release-change feedback, corrected failure-state expectations, and preserved errors through unrelated successful checks.
- Targeted transfer/status recovery run: **14 passed**, both projects.
- Additional help/storage/race run: 11 passed / 1 failed; fixed collection-read failure scope so authoritative local recovery clears it.
- Metadata-recovery red test failed on both projects; the narrow worker fix addresses obsolete persisted metadata failures without redownloading.
- First complete regression: **500 passed, 0 failed** (5.4 minutes), desktop Chrome + Pixel emulation.
- CLI: **10 passed, 0 failed**.
- Post-review focused run: 138 passed / 2 failed, solely a new fixture expecting 512 committed bytes before its full-size chunk was validated. Corrected that fixture assertion to the worker's honest zero-byte checkpoint; both targeted desktop/mobile cases then passed.
- Additional cross-tab release-refusal recovery test failed on both projects; added fresh-completion evidence handling so another tab's successful verified recovery clears the obsolete refusal, but an older working snapshot cannot hide a failed replacement.
- Expanded full regression: **506 passed, 0 failed** (9.2 minutes), desktop Chrome + Pixel emulation. This run preceded the final ordering/recovery fixes described below; it is not claimed as a full-suite run of the final source.
- The subsequent 140-case focused run returned **138 passed / 2 failed**, both intermittent mobile cases. Tickets stayed open. Sixteen immediate repeats passed, so deterministic held-reply fixtures were added rather than treating that green rerun as proof.
- Deterministic red tests reproduced two production UI ordering faults: cached progress availability could displace an authoritative local Recheck after eviction; an unrelated foreground scheduling command could supersede a pending explicit-download refusal. Full verification now outranks cached reads within the same player-operation epoch, and foreground scheduling is not a new player intent. The release-race fixture also waits for the updated disclosure before unblocking persistence, ensuring the intended metadata-before-command ordering.
- Both fixes passed **48/48 repeated desktop/mobile race cases** (six repetitions per case/project).
- Final complete focused group against the final source in `review-repo/` on port 65310: **144 passed, 0 failed** (1.5 minutes). Includes required/full readiness, collection consent/transfer/storage/recovery, safe Suite transitions, contextual help, keyboard/touch and narrow-screen accessibility.
- Final source/test bytes in the original checkout were compared with the tested review copy and matched. Prior unrelated modified Tool source, glossary, ADR, landing code and Playwright config matched the initial copy. Final `git diff --check` passed.

## Final review

Reviewed manually on two axes, without delegates or git mutations, against the approved spec and original uncommitted baseline.

**Standards:** shared root UI and existing worker/Playwright patterns retained; no new framework, dependencies, test-only production API or broad prefactor. `git diff --check` passed. The large pre-existing diff is not claimed as this task's work.

**Spec:** review tightened stale-result guards, focus recovery when urgent controls return to collapsed Advanced, truthful unknown-total/checkpoint progress, unsupported/invalid-size guidance, relevant failure clearing across tabs, and obsolete metadata-error recovery. Destructive removal/replace, update checkpoints, rollback compatibility, pinned readers and personal-data preservation remain guarded.

Final focused checks cover the review findings. No remaining blocking finding is known for this local UI scope. All three local tickets are resolved; no commit, release, deployment or physical-device approval is implied.

## Limits

These are local fixture-based browser results, not physical-device or screen-reader certification. Physical Android installed-PWA, iOS/Add to Home Screen, assistive-technology, and representative production-scale mobile memory/storage validation remain pending. Existing build warnings about `/identity/identity.css` were nonfatal; no claim is made that this task resolves them.
