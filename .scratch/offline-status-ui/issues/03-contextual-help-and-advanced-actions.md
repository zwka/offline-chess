# 03 — Contextual help and advanced actions

Status: resolved
Type: task
Blocked by: 01
Approval: project owner approved all three tickets, browser seam and blocking edges; Slack waived.

## Scope and acceptance

Implement all acceptance criteria in [draft ticket 03](../draft-tickets.md#03-contextual-help-and-advanced-actions), using the [approved spec](../spec.md). Adjacent accessible inline help; full advanced diagnostics and guarded maintenance; mobile, keyboard and destructive-cancellation coverage.

## Execution history

- 2026-12-26: Approved for local implementation and fixture-only desktop/mobile tests in an isolated temporary copy. No dependency on 02.
- 2026-12-26: Shared layout available; claimed and inline help implemented. Both Themes at 320px, keyboard/touch help and removal cancellation checks pass. Final regression/review pending.
- 2026-12-26: Full regression passed 506/506, including personal replacement, safe reload/rollback and pinned-reader removal safeguards. Final focused rerun pending. See [delivery evidence](../implementation.md).

## Implementation

- Adjacent named information controls expose `aria-expanded` / `aria-controls` and inline help, including routine, pause/retry, targeted repair, metadata checks, removal/confirmation/cancel, safe transitions and backup.
- Advanced retains diagnostic counts/paths, sample information, recency, estimates/persistence, storage costs and maintenance actions; urgent recovery is promoted without duplicating operations.
- Coverage: pointer, keyboard and emulated touch help without transfers or mutation; modal Tab/Shift+Tab, Escape/focus return and recovery focus; 320px in both Themes, minimum button sizes, contrast, overflow and canceled removal.

## Answer

Delivered locally. Final **144/144** focused desktop/mobile checks passed, including named inline help, initially collapsed Advanced, 320px/both Themes, touch targets, modal traversal/focus, urgent recovery and guarded maintenance. Expanded regression passed **506/506**, including backup replacement/cancellation and safe transitions. [Evidence and physical-device/assistive-technology limitations](../implementation.md).

## Comments

- 2026-12-26: Resolved after final focused tests and manual review. No network publication or live-app changes.
