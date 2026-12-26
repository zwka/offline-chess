# 06: Resume and deduplicate collection transfers

What to build: A collection transfer shared by multiple clients exposes honest progress and survives interruption through safe resumption or an explained restart, without duplicate concurrent downloads.

Blocked by: 05 — automatic and explicit refresh lifecycle.
Status: in-progress
Approval: project owner approved local implementation; Slack waived. No publication authorized.
Spec: ../spec.md — decision 5

- [x] Coordinate one origin-wide transfer per collection/release across Tools, tabs, and worker replacements; safely reclaim an interrupted owner without accepting stale writes.
- [x] Persist safe job/checkpoint identity and expose queued/downloading/verifying/paused/failed/complete stages with byte totals when known and indeterminate progress otherwise.
- [x] Resume immutable content only with matching release identity and validated ranges/validators; invalid ranges, changed payloads, or unsupported servers safely restart rather than splice releases.
- [x] Terminate/reopen/reconnect journeys resume at an eligible opportunity and retain the old compatible snapshot. Cancellation does not create an immediate automatic restart loop.
- [ ] Evaluate monolithic resumable versus chunked storage with representative mobile memory, storage amplification, hosting/range support, request overhead, and interruption recovery evidence.
- [x] Record the evidence and decision in this ticket's Comments during implementation. Chunking is optional; use the simpler monolithic approach unless measured requirements justify chunks.
- [x] Browser tests verify one network transfer under concurrent requests, progress, stale-owner recovery, range success/rejection, unknown totals, restart fallback, and mid-transfer worker termination.

## Comments

### Approved local implementation and delivery evaluation

Local approval supersedes the draft note. Web Locks fence origin-wide writers; durable verified chunks/job records support recovery; strong ETag plus exact Content-Range gates resume; mismatched validators restart without splicing; cancellation aborts the local request and signals other worker owners. Progress is coalesced independently from required-resource verification.

The current delivery is **one monolithic immutable network payload with bounded local Blob chunks**, not hundreds of network chunk URLs. Local chunks are at most 1 MiB so native Web Crypto never needs the entire production response in memory. Descriptor overhead is roughly 100 bytes per MiB; old plus candidate payload storage is approximately 2× payload size before reader retirement, plus metadata/safety allowance. Normal delivery uses one body request; a supported resume adds one ranged request, while invalid identity requires a fresh request.

Tiny deterministic tests demonstrate concurrent deduplication, interruption after a verified 512-byte checkpoint, valid Range resume and changed-validator restart on desktop/Pixel emulation. These are correctness evidence, **not representative mobile memory or hosting benchmarks**. Separate network chunking is not selected; physical mobile peak-memory, storage amplification and hosting support measurements remain acceptance work, as do terminated-worker/stale-owner and stalled-transfer cancellation cases. See [implementation record](../implementation.md).

### Continuation

Local correctness gaps are closed: browser tests now forcibly stop/restart the real Chrome worker after a durable 512-byte checkpoint, validate the new owner's Range resume, pause an actually stalled body and verify explicit retry versus automatic deferral. Concurrency, validators, restart and pinned lifecycle cases run on desktop and Pixel emulation.

**Remaining acceptance:** representative physical mobile peak-memory/storage/recovery measurements and actual hosting Range/ETag evidence. No production transfer or physical benchmark is authorized/performed here. The chosen monolithic-network/bounded-local-Blob delivery is not represented as physically measured. Status remains in-progress for that explicit criterion. See [implementation.md](../implementation.md).
