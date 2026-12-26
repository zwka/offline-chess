# Verified offline readiness — local implementation

This implementation is under acceptance testing, not a physical-device release certification. Outstanding work is tracked in [.scratch/verified-offline-updates](../.scratch/verified-offline-updates/implementation.md).

The build injects the shared readiness control into the Landing Page and all four Tools. `scripts/suite-worker.js` and `scripts/collection-worker.js` are assembled into one root worker; the Tools retain independent personal stores.

## Suite resources

The deployment descriptor records the size and SHA-256 of every required resource, including the sample. Installation rejects missing, failed, or wrong-deployment bytes. Failed replacements do not activate. Required resources are served from the selected complete build, never by searching arbitrary caches or caching newer network responses into an older controller.

Updates wait for the player's safe-reload action or for all Suite tabs to close. Explicit reload checkpoints Saved Activities and pauses Trainer timing, refuses in-progress generation/Reader imports, and requires other Suite tabs to close. Personal restore and transitions share a write barrier. Compatible previous versions can be selected with a reload; unknown personal-data schemas refuse rollback. `DATA_SCHEMA` must change when a future migration breaks backward compatibility. Keep migrations additive/reversible while the previous-version window is retained.

The active and previous complete versions are retained. After a successful current-version readiness check, only previously activated, retired Suite-owned caches are eligible for pruning. Failed never-complete installation staging is removed without touching complete versions or legacy adoption sources. Unknown legacy caches, collection adoption sources, and personal stores are not swept.

Local verification checks actual required bytes. Repair is a separate network action that fetches only missing/invalid resources and accepts only the chosen target's hashes. An old deployment no longer hosted cannot be silently repaired with different bytes.

## Independent Puzzle Collections

Collection releases do not participate in Suite build identity or required precaching. The build publishes `collection-release.json` and an immutable `/collection-payloads/<SHA-256>.jsonl.gz`. Static hosting must preserve these bytes and should retain immutable release URLs across metadata changes. No account, upload, or external runtime service is introduced.

The first full download shows the current descriptor's transfer size beside “Automatic updates may use mobile data.” One activation is explicit approval for that release, with immediate queued progress before persistence/storage/worker preparation; there is no second download confirmation. A changed release refuses the old gesture and requires fresh disclosure and activation. Entering a Tool, Generate, readiness checks, and HEAD do not warm a full body. Without a controlling worker, the assembled Generator uses the sample rather than falling back to an unconsented network collection. Source App loading remains independent.

The worker uses one monolithic network response and bounded, at-most-1-MiB local Blob chunks in `offline-chess-collections-v1`. The trusted descriptor contains whole-payload identity plus ordered per-chunk SHA-256 expectations. Web Crypto verifies the actual chunk bytes; streaming gzip/JSONL validation checks format and record count before a single IndexedDB transaction commits the verified descriptor and active pointer. The browser does **not** recompute one whole-payload SHA-256 in memory; chunk hashes are the download integrity boundary. A same-release descriptor cannot change the active byte layout.

Failed candidates leave the active snapshot unchanged. Generator pins the selected release; live-client pins protect old payloads, and owned unreferenced chunks can be retired. Local readiness inspects actual Blob sizes/entries without decompressing or hashing the full collection on each opening. Explicit installed-release repair rehashes checkpoints and verifies format.

Recognized legacy `offline-chess-suite-v1-<12 hex>` caches may be adopted against locally authoritative descriptors. The old manifest, bytes, chunk hashes and format must verify before installation consent is established. Original caches are preserved on failure; no arbitrary stale cache or sample is called a verified full collection.

Installed collections check metadata on foreground/reconnect, coalesced daily with bounded retry intervals and a distinct explicit check. Cellular and missing network-information APIs are eligible. Opening readiness itself is not the scheduling trigger. Cancellation preserves consent, aborts the running request, and defers automatic retry until the next eligible check. Browser termination can stop execution; closed-app background completion is not promised.

Web Locks coordinate transfers across clients and worker versions. Verified chunk checkpoints can resume only with a strong matching ETag and exact Content-Range; unsupported/changed validators restart safely. Actual quota failures are authoritative. Preflight requires estimated replacement headroom plus a safety allowance; unknown estimates require a target-specific explicit attempt. Persistence is requested only from explicit setup. Removal is separately confirmed, clears eligibility, and retains bytes still pinned by live readers.

## Checks and limits

Readiness is rechecked on entry, details opening, focus/foreground, reconnect, controller/cache changes, explicit Recheck and visible-page polling. Progress notifications are coalesced separately rather than repeatedly hashing every Tool resource per downloaded chunk. Browser eviction may occur between checks.

Both the main control and dialog show red **Not ready** until Tool resources and a compatible full snapshot verify locally, green **Ready** when both verify, or orange **Error** on a current failure. Tool/sample usability remains separate. Failed replacement errors retain precedence through unrelated local checks while preserving the working snapshot and personal work; relevant recovery clears them.

The normal panel contains the component summaries, appropriate setup/recovery, progress, Recheck and Close. **Advanced** starts collapsed on every opening and retains approximate origin usage/quota, persistence outcome, active release cost, actual retained/staged cost, candidate demand and safety allowance, resource paths, sample diagnostics and maintenance/backup actions. Estimates are not exact free disk space. It records local-entry checks, full integrity verification and metadata-check recency separately. Adjacent named information buttons reveal inline help by click, touch, Enter or Space without executing actions. Collection removal and personal replacement retain separate destructive confirmations.

Progress has a named progressbar, with stage/error announcements rather than announcing every byte update. Modal keyboard traversal wraps within controls and restores focus on cancellation; both Themes and narrow touch viewports have automated checks, not a manual screen-reader certification. See [.scratch/offline-status-ui](../.scratch/offline-status-ui/) for approved UI tickets and execution evidence.

The local suite uses isolated desktop Chrome and Pixel browser emulation with tiny deterministic releases. Playwright's test-server environment replaces optional production resources with the sample fixture, including service-worker-disabled journeys. Physical Android installed-PWA, iOS/Add to Home Screen, assistive technology and representative mobile memory/storage measurements remain pending. See the implementation record for actual commands/results and known gaps.
