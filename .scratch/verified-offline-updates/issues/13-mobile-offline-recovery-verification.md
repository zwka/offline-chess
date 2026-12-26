# 13: Verify mobile offline-update and recovery journeys

What to build: Establish release evidence that players can install, refresh, repair, back up, and restore the Suite on mobile without losing offline content or personal data.

Blocked by: 07 — full readiness/update/repair journey; 12 — full personal backup/restore journey.
Status: in-progress
Approval: project owner approved local implementation; Slack waived. No publication authorized.
Spec: ../spec.md — Testing Decisions and all ADR-0002 scope

- [x] Extend existing assembled-Suite browser journeys to narrow touch/mobile configurations with real service-worker/cache behavior; retain desktop regression coverage and tiny deterministic collection fixtures.
- [x] Integrate readiness Free space/Export backup links with the completed backup flow; check every Landing Page/Tool entry point and both Themes.
- [x] Exercise install/update atomicity, legacy adoption, first-download consent, cellular-eligible automatic refresh, incompatible releases, old-snapshot continuity, eviction, quota failure, retry/repair, resumable/deduplicated transfers, and concurrent clients.
- [x] Exercise full cross-Tool round trip, exact duplicates, conflicting active Runs/activities/preferences, repeated restores, confirmed replacement, interrupted commit recovery, and unchanged scoring/timing/Handoff/solution gating.
- [ ] Record physical Android Chrome installed-PWA evidence for install, mobile-data refresh, airplane-mode cold launch of all four Tools, suspension/termination/resume, storage pressure, and backup download/file restore.
- [ ] Record iOS Safari/Add to Home Screen smoke evidence where supported for offline launch, suspension, persistence limitations, file save/picker restore, and actionable unsupported-state messaging.
- [ ] Record device/OS/browser and accessibility checks for keyboard, touch, focus, screen-reader labels/progress, and narrow layouts. Distinguish physical results from emulation.
- [ ] Record representative mobile memory/storage and transfer recovery evidence supporting the chunking decision from ticket 06. Do not silently convert chunking evaluation into a mandatory rewrite.
- [x] Update existing implementation documentation only when behavior is delivered; explicitly list remaining platform limitations, unavailable devices, and pending manual checks. Missing physical testing is not a pass.
- [x] Verify no native rewrite, account/cloud service, broad origin reset, mandatory full-collection precache, or production-database download in CI has been introduced.

## Comments

### Approved local execution; physical checks not performed

Local approval supersedes the draft note. Added desktop Chrome and Pixel 7 Chromium emulation, isolated test profiles, fixture-only optional payloads in the test server, new worker/collection/backup journeys and updated obsolete HEAD-warming/build-bound tests to the approved independent lifecycle. Existing Tool regression coverage is retained. A mobile-only hidden retry count was made visible.

No private device was accessed. **Android installed-PWA and iOS Safari/Add to Home Screen physical checks are pending**, as are real mobile memory/storage/hosting measurements and manual screen-reader testing. Emulation is not evidence of physical installation, mobile-data billing, eviction/persistence, OS suspension or file save/picker behavior. Actual commands, failures and remaining scope are in [implementation.md](../implementation.md); this ticket is not a release pass.

Final automated evidence: 368/368 full desktop/Pixel regressions passed, then 50/50 focused update/collection/backup cases passed after a final consent-target race fix; CLI 10/10 passed. Full and focused counts overlap and must not be summed as unique tests. The last added consent cases were included in the focused run, not a subsequent full-suite run. Test failures and the corrected local-production-fixture exposure are preserved in the implementation record.

Draft pending approval. Feature slices include their own automated tests; this is integrated mobile/release validation, not deferral of all testing to the end.

### Continuation — local automation complete; physical acceptance pending

The continuation in [implementation.md](../implementation.md) supersedes the earlier 368/50 counts and historical local-gap list. Integrated retained-context activation, coordinated checkpoint export, nested conflicts, all-six-drill backups, storage/recency presentation, actual worker termination, pre/post-commit legacy adoption, quota/journal failure handling and keyboard/narrow/both-Theme accessibility now have focused desktop/Pixel automation. Final focused/full results are recorded there.

**Precise remaining gaps:** physical Android installed-PWA/mobile-data/offline/OS lifecycle/storage/file flows; iOS Safari/Add to Home Screen smoke checks; actual screen-reader announcements/usability; representative mobile memory/storage/recovery measurements and actual hosting Range/ETag behavior. No phone, physical file picker, real cellular transfer or assistive-technology pass is claimed. This ticket remains in-progress; local automation is not a release certification.

Final post-fix evidence: **198/198 focused browser cases**, followed by **482/482 full browser cases**, desktop Chrome plus Pixel emulation at two workers; **10/10 CLI cases**. No retries/skips were used for the final passes. These supersede the earlier counts as current local evidence, not as physical-device acceptance. Exact commands, durations, failures and fixes are preserved in [implementation.md](../implementation.md).
