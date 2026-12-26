# 08: Export a consistent Suite personal backup

What to build: A player exports one validated, versioned local archive containing personal content, history, preferences, and paused Saved Activities from all four Tools.

Blocked by: None (independent draft frontier).
Status: resolved
Approval: project owner approved local implementation; Slack waived. No publication authorized.
Spec: ../spec.md — decision 7

- [x] Offer a Suite-level local-file export with schema inventory, export time, and a clear private-content/not-encrypted warning; no upload or external service.
- [x] Include Reader original bytes/library/bookmarks/study position; Generator filters/seed/output; Trainer sets/archive state/all Runs/results/time; Blind Chess Attempts/preferences/paused activity; and shared Theme/durable preferences.
- [x] Preserve meaningful pending Handoff and Puzzle Solution Study references with their required content without replaying transport flags or weakening solution gating.
- [x] Obtain a coordinated checkpoint across independent stores/clients, pausing clocks without adding Active Solving Time. Fail with the affected Tool named if a complete consistent export cannot be read.
- [x] Exclude Suite caches, Puzzle Collection payloads, staging transfers, and disposable runtime flags. Preserve existing per-Tool export/import contracts.
- [x] Validate record relationships and content before offering the download; show completion accurately without claiming the file was saved externally.
- [x] Browser tests export populated and empty Suites, inspect all personal sections and original bytes, verify paused exact activity state and exclusions, and exercise read/checkpoint/download failures and concurrent clients.

## Comments

### Approved local implementation

Local approval supersedes the draft note. Added a local versioned/checksummed archive, original Reader bytes, independent Tool personal stores, shared Theme/recovery alternatives, private-content warning and cache/collection exclusions. Export validates all sections and refuses live Tool tabs or an unreadable Tool rather than omitting them. Navigation checkpoints work before entering the exclusive backup page.

Remaining: exhaustive populated cross-Tool/Attempts/Handoff/solution-context inventories, read/checkpoint/download failure cases and physical save/picker checks. Automatic checkpoint collection across live tabs is not implemented: players must save/close them. See [implementation record](../implementation.md).

Draft pending approval. Export is independently useful before restore ships. Use existing Tool storage boundaries rather than replacing their databases.

## Answer

Local criteria delivered. One populated four-Tool archive round trip verifies original Reader content/study, exact Generator output, Trainer results/time/Run graph, Blind Chess Attempts/paused activity, Theme and gated solution context. All six drills have backup-specific paused round trips. An explicit coordinated export checkpoints live clients and unloads Tool code into passive paused cover pages before acquiring exclusive access; named checkpoint failure/timeout refuses export. Ordinary export still refuses live tabs. Read, checkpoint and download failures are covered, and no download offer claims an external save. Physical file save/picker checks remain in 13. See [implementation.md](../implementation.md).
