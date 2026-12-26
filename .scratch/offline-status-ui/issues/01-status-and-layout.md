# 01 — Status and layout

Status: resolved
Type: task
Blocked by: None
Approval: project owner approved all three tickets, browser seam and blocking edges; Slack waived.

## Scope and acceptance

Implement all acceptance criteria in [draft ticket 01](../draft-tickets.md#01-status-and-layout), using the [approved spec](../spec.md). Both headlines share conservative red/orange/green status; minimal mobile panel; diagnostics and maintenance under collapsed Advanced; preserve working data and independent Tool usability.

## Execution history

- 2026-12-26: Claimed for local source implementation. Existing uncommitted work preserved. Builds/browser tests restricted to isolated temporary copy; no git operations, publication, deployment or delegation.
- 2026-12-26: Implemented shared combined presentation, separate component summaries, responsive minimal panel, collapsed Advanced, failure precedence and stale-result guards. Full regression passed 506/506; final focused rerun includes the last cross-tab recovery correction. See [delivery evidence](../implementation.md).

## Implementation

- `public/offline-status.js` / `public/offline-status.css`: shared status and layout.
- `scripts/collection-worker.js`: retire only authoritatively obsolete metadata/candidate failures, not failed same-release repairs.
- Coverage: `tests/e2e/offline-status-ui.spec.ts`, `offline-readiness.spec.ts`, `full-index-readiness.spec.ts`, and `verified-collections.spec.ts`; all five entry surfaces, component independence, both headlines, unsupported/evicted/failing storage, local recovery, retained snapshots and asynchronous ordering.

## Answer

Delivered and manually reviewed locally. Final focused desktop/mobile group: **144/144 passed**, including deterministic authoritative-Recheck/foreground-intent ordering regressions; repeated race checks: **48/48 passed**. Expanded regression before the final ordering corrections: **506/506 passed**. Root `dist` remains identical across all 88 files. See [complete outcomes and limits](../implementation.md); physical-device/assistive-technology release validation remains separate.

## Comments

- 2026-12-26: Resolved after final focused tests and diff review. Prior unrelated changes preserved; no live-app, tunnel, server, git or publication actions.
