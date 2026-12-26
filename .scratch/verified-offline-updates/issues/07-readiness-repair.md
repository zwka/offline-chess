# 07: Expose actionable readiness and targeted repair

What to build: Players can inspect independent Tool/collection readiness and take a safe next action from the Landing Page or any Tool without a hidden first download or destructive reset.

Blocked by: 01 — Suite install/recovery; 06 — complete collection transfer lifecycle.
Status: resolved
Approval: project owner approved local implementation; Slack waived. No publication authorized.
Spec: ../spec.md — decision 6

- [x] Provide one responsive readiness screen from the existing quiet control on the Landing Page and all four Tools; keep the Landing Page an equal Tool chooser.
- [x] Distinguish required Tool readiness, sample availability, active collection release, pending Suite update, and candidate transfer status, including “available offline; update failed/paused.”
- [x] Show meaningful checking, incomplete, unavailable, incompatible, evicted, storage-error, insufficient-space, update-ready, transfer, and repair states with what remains usable and an actionable next step.
- [x] Local Recheck performs no collection fetch/HEAD warming and no repair. Check for updates, Download, Retry/Resume, Repair, Update Suite, and confirmed removal are distinct operations.
- [x] Targeted repair fetches only chosen missing/corrupt resources into safe staging, verifies before promotion, and preserves compatible versions and personal stores.
- [x] Recheck/invalidate after controller/cache/commit changes, foreground/focus/reconnect, explicit requests, and visible-page polling; expose recency and browser eviction limitations.
- [x] Browser tests cover entry from every Tool, eviction, failed storage reads, offline checks without network traffic, targeted repair failures/retry, and no duplicate jobs.
- [x] Verify narrow-screen layout, keyboard/focus behavior, screen-reader names, non-color-only feedback, and restrained progress/error announcements in both Themes.

## Comments

### Approved local implementation

Local approval supersedes the draft note. All five surfaces expose shared readiness with current Tool/sample status, separate active collection/job state, first-download confirmation, metadata check, installed-release repair, pause/removal, safe Suite reload/rollback, targeted required-resource repair and an operational personal-backup link. Local rechecks do not fetch collection bodies.

Remaining: fuller retained-space/verification-recency UI, richer targeted-repair error/action combinations, installed-collection corruption repair tests and assistive-technology/manual focus checks. Existing readiness journeys cover both Themes and phone-width keyboard controls. See [implementation record](../implementation.md).

Draft pending approval. Export backup links become operational with ticket 08; final release integration checks this in ticket 13.

## Answer

Local criteria delivered. Storage inventory and separate local/full-integrity/metadata recency are now visible alongside independent active/job states and safe recovery instructions. Eviction and same-size corruption repair preserve personal data. Both Themes and narrow touch views have named progress, accessible modal descriptions, safe focus, full Tab wrapping and Escape/focus-return checks in `verified-accessibility`; shared entry/repair journeys remain covered across all five surfaces. Actual VoiceOver/TalkBack behavior is explicitly unverified under ticket 13, not claimed from DOM accessibility checks. See [implementation.md](../implementation.md).
