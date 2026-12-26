// The worker owns the versioned required-resource list. Verification only reads
// that cache; it never fetches, repairs, or probes the optional full index.
import { keepDialogFocus } from "./suite-dialog.js";
const host = document.createElement("div");
host.id = "suite-offline-status";
host.innerHTML = `<button type="button" aria-haspopup="dialog">Offline status: Not ready</button>
  <dialog aria-labelledby="suite-offline-title">
    <h2 id="suite-offline-title" tabindex="-1">Offline readiness</h2>
    <p data-headline role="status" aria-label="Combined offline readiness">Not ready</p>
    <p data-tools></p><p data-collection-summary></p>
    <p data-feedback aria-live="polite"></p>
    <p data-collection-job aria-live="off"></p>
    <p data-transfer-announcement role="status"></p>
    <progress data-transfer-progress aria-label="Collection download progress" hidden></progress>
    <button type="button" data-download aria-describedby="suite-download-policy" hidden>Download full collection</button>
    <p id="suite-download-policy" data-download-disclosure>Automatic updates may use mobile data.</p>
    <button type="button" data-cancel-transfer hidden>Pause collection download</button>
    <button type="button" data-recheck>Recheck resources</button>
    <div data-recovery></div>
    <details data-advanced><summary>Advanced</summary>
    <p data-connectivity></p><p data-result></p>
    <p data-update aria-live="polite"></p>
    <button type="button" data-activate hidden>Save work and reload into update</button>
    <button type="button" data-rollback hidden>Reload previous compatible Suite</button>
    <p data-offline-sample>Sample puzzle index: checking.</p>
    <section data-offline-database></section>
    <p data-storage></p><p data-recency></p>
    <button type="button" data-repair-collection hidden>Repair installed collection</button>
    <button type="button" data-check-collections>Check for collection updates</button>
    <button type="button" data-remove hidden>Remove full collection</button>
    <section data-remove-confirm hidden><p>Remove this optional collection and stop automatic refresh? Your generated Puzzle Sets, Runs and other personal work are not removed.</p>
      <button type="button" data-remove-yes>Confirm collection removal</button>
      <button type="button" data-remove-no>Keep collection</button>
    </section>
    <p>Your browser can remove stored resources between checks. Recheck before leaving connectivity. To free space, export personal backup before removing an optional collection; never clear all browser data to repair the Suite.</p>
    <details><summary>Required resource details</summary><p data-count></p><ul data-missing></ul></details>
    <button type="button" data-repair>Repair required resources</button>
    <p><a href="/personal-backup.html" data-suite-navigation>Export / restore Suite personal backup</a></p>
    </details>
    <form method="dialog"><button>Close</button></form>
  </dialog>`;
// Optional hook for refreshed headers; the fallback stays in normal flow.
(document.querySelector("[data-offline-status-slot], .topbar-actions") || document.body).append(host);
const button = host.querySelector("button");
const dialog = host.querySelector("dialog");
keepDialogFocus(dialog);
const advanced = host.querySelector("[data-advanced]");
const recovery = host.querySelector("[data-recovery]");
const actionRows = new Map();
const helpText = {
  download: ["Download full collection", "Downloads the disclosed release over the network and enables automatic updates on mobile data. Temporary staging space is needed; browser eviction remains possible. Personal work is preserved."],
  recheck: ["Recheck resources", "Checks local stored resources only, without downloading or rehashing the full collection. It changes no personal data and cannot prevent later browser eviction."],
  "cancel-transfer": ["Pause collection download", "Stops the current network transfer once the worker job exists. Validated checkpoints and your existing snapshot and personal work are preserved; retry can resume."],
  repair: ["Repair required resources", "Fetches only missing or invalid Tool resources over the network. Preserves collections and personal work; connectivity is required."],
  "repair-collection": ["Repair installed collection", "Fetches and verifies the installed release over the network, using temporary staging space. Keeps the previous snapshot and personal work until successful promotion."],
  "check-collections": ["Check for collection updates", "Checks release metadata over the network. After download consent this may automatically refresh the full collection, including on mobile data. Keeps the old snapshot if replacement fails."],
  remove: ["Remove full collection", "Requires separate confirmation. Removes active collection availability and automatic updates, not generated Puzzle Sets, Runs or other personal data. Pinned readers may retain bytes."],
  activate: ["Save work and reload into update", "Checkpoints personal work and requests a verified Suite update. Refuses while work or another tab blocks safe activation; may reload the page, but does not clear your data."],
  rollback: ["Reload previous compatible Suite", "Checkpoints work and reloads a retained compatible Suite locally. Compatibility and other-tab guards can refuse; personal work is preserved."],
  "remove-yes": ["Confirm collection removal", "Confirms collection removal and stops automatic refresh. Personal work and pinned readers are preserved; this is not a browser-data reset."],
  "remove-no": ["Keep collection", "Cancels removal locally. No network access or stored data changes."],
};
function addHelp(action, name, text, key) {
  const row = document.createElement("div"); row.className = "suite-action";
  action.before(row); row.append(action);
  const info = document.createElement("button");
  info.type = "button"; info.textContent = "ⓘ";
  info.setAttribute("aria-label", `About ${name}`);
  info.setAttribute("aria-expanded", "false");
  const content = document.createElement("p");
  content.id = `suite-help-${key}`; content.hidden = true; content.textContent = text;
  info.setAttribute("aria-controls", content.id);
  info.addEventListener("click", () => {
    content.hidden = !content.hidden;
    info.setAttribute("aria-expanded", String(!content.hidden));
  });
  row.append(info, content);
  const sync = () => {
    if (action.hidden && row.contains(document.activeElement) && dialog.open) host.querySelector("[data-recheck]").focus();
    row.hidden = action.hidden;
  };
  new MutationObserver(sync).observe(action, { attributes: true, attributeFilter: ["hidden"] });
  sync(); actionRows.set(key, row);
}
for (const [key, [name, text]] of Object.entries(helpText)) addHelp(host.querySelector(`[data-${key}]`), name, text, key);
addHelp(host.querySelector("a[data-suite-navigation]"), "Export / restore Suite personal backup",
  "Opens local backup tools to export or restore personal work, not collection payloads. Replacing personal data requires separate review and confirmation.", "backup");
let tools = { state: "checking" };
let collection = { state: "checking" };
const failures = new Map();
let checking = false;
function present() {
  const failed = failures.size || installationFailed || tools.state === "failure" || collection.state === "failure" || collection.job?.stage === "failed";
  const state = failed ? "error" : tools.state === "ready" && collection.state === "available" ? "ready" : "not-ready";
  const label = { error: "Error", ready: "Ready", "not-ready": "Not ready" }[state];
  button.textContent = `Offline status: ${label}`;
  button.dataset.state = state;
  const headline = host.querySelector("[data-headline]");
  headline.textContent = label; headline.dataset.state = state;
  host.querySelector("[data-tools]").textContent = tools.state === "ready" ? "Tools: usable offline." : `Tools: ${tools.state === "checking" ? "checking…" : "not verified locally. Recheck or repair required resources."}`;
  host.querySelector("[data-collection-summary]").textContent = collection.state === "available" ? "Full collection: available offline." : `Full collection: ${collection.state === "checking" ? "checking…" : "not verified. Tools and sample can still be used when available."}`;
  host.querySelector("[data-feedback]").textContent = failed
    ? `${[...failures.values()][0] || collection.job?.reason || "Verification failed."} Retry the affected action; existing work is preserved.${collection.state === "available" ? " The previous full collection remains usable." : ""}`
    : checking || tools.state === "checking" || collection.state === "checking" ? "Checking locally…"
      : tools.state === "unavailable" ? "Local verification needs browser support and a controlling Suite worker. Reopen after installation, then Recheck." : "";
  for (const [key, urgent] of [
    ["repair", tools.state !== "ready" && tools.state !== "checking"],
    ["check-collections", failed && tools.state === "ready"],
    ["repair-collection", collection.state === "incomplete" && !!collection.active],
    ["activate", installationFailed || failures.has("suite")],
    ["rollback", tools.state === "incomplete" || failures.has("suite")],
  ]) {
    const row = actionRows.get(key);
    const parent = urgent ? recovery : advanced;
    if (row.parentElement !== parent) {
      if (parent === advanced && !advanced.open && row.contains(document.activeElement)) host.querySelector("[data-recheck]").focus();
      parent.append(row);
    }
  }
}
let generation = 0;
let installationFailed = false;
let databaseWasAvailable = false;
let collectionDescriptor;
let pendingDownload = false;
let activeRelease;
let transitionApproved = false;
let storageGeneration = 0;
let persistenceOutcome;
let announcedStage;
let collectionGeneration = 0;
let collectionRevision = 0;
let statusRequest = 0;
let collectionFailureAt = 0;
function collectionFailed(error) {
  collectionFailureAt = Date.now();
  failures.set("collection", error.message);
}
function transferSize(bytes) {
  if (bytes < 10240) return `${bytes} bytes`;
  const unit = bytes < 1024 ** 2 ? "KiB" : bytes < 1024 ** 3 ? "MiB" : "GiB";
  const divisor = { KiB: 1024, MiB: 1024 ** 2, GiB: 1024 ** 3 }[unit];
  return `${(bytes / divisor).toFixed(1)} ${unit}`;
}
function canDisclose(descriptor) {
  return descriptor?.format === 1 && Number.isSafeInteger(descriptor.bytes) && descriptor.bytes > 0 &&
    typeof descriptor.release === "string" && /^[a-f0-9]{64}$/.test(descriptor.release);
}
async function showStorage(database) {
  const id = ++storageGeneration;
  let estimate, persistence = "unsupported";
  try { estimate = await navigator.storage?.estimate?.(); } catch { /* Unknown, not unlimited. */ }
  try {
    if (navigator.storage?.persisted) persistence = await navigator.storage.persisted() ? "granted" : "not granted";
  } catch { persistence = "unavailable"; }
  if (id !== storageGeneration) return;
  const inventory = database.storage;
  host.querySelector("[data-storage]").textContent = `Persistent storage: ${persistenceOutcome || persistence}. Approximate origin usage ${estimate?.usage ?? "unknown"} / quota ${estimate?.quota ?? "unknown"} bytes; estimates are not free disk space and persistence cannot guarantee against eviction. ${
    inventory ? `Collection storage: active release ${inventory.activeBytes} bytes; retained / staged bytes ${inventory.retainedBytes}; total stored ${inventory.storedBytes}. Candidate transfer / staging demand ${inventory.candidateBytes} extra bytes plus ${inventory.safetyBytes} bytes safety allowance. Existing origin usage already includes retained data and any legacy migration source; adoption needs an additional payload copy.` : "Collection storage inventory is unavailable; no empty-store claim is made."}`;
}
function renderCollection(database) {
  collectionDescriptor = database.descriptor;
  activeRelease = database.active;
  const downloading = ["queued", "downloading", "verifying"].includes(database.job?.stage);
  const informed = canDisclose(collectionDescriptor);
  const download = host.querySelector("[data-download]");
  download.hidden = !informed || downloading || (database.state === "available" && database.active === collectionDescriptor?.release && !failures.size && database.job?.stage !== "failed");
  download.disabled = pendingDownload;
  download.textContent = `${database.active ? "Retry / repair collection" : "Download full collection"}${informed ? ` — ${transferSize(collectionDescriptor.bytes)}` : ""}`;
  actionRows.get("download").querySelector("[aria-controls]").setAttribute("aria-label", database.active ? "About Retry / repair collection" : "About Download full collection");
  host.querySelector("[data-download-disclosure]").hidden = download.hidden;
  host.querySelector("[data-remove]").hidden = !database.active;
  host.querySelector("[data-repair-collection]").hidden = !database.active || downloading;
  host.querySelector("[data-cancel-transfer]").hidden = !downloading;
  const job = pendingDownload && !downloading ? { stage: "queued", reason: "Starting; waiting for local preparation." } : database.job;
  host.querySelector("[data-collection-job]").textContent = job
    ? `Collection ${job.stage}: ${job.bytes ?? 0}${job.total ? ` / ${job.total}` : ""} bytes. ${job.reason || ""}` : failures.get("collection") || "";
  const progress = host.querySelector("[data-transfer-progress]");
  progress.hidden = !downloading && !pendingDownload;
  if (Number.isFinite(job?.total) && job.total > 0) {
    progress.max = job.total; progress.value = Math.min(job.bytes || 0, job.total);
  } else progress.removeAttribute("value");
  const announcement = job ? `${job.stage}: ${job.reason || ""}` : "";
  if (announcement !== announcedStage) {
    announcedStage = announcement;
    host.querySelector("[data-transfer-announcement]").textContent = announcement ? `Collection ${announcement}` : "";
  }
  const date = value => value ? new Date(value).toLocaleString() : "not recorded";
  host.querySelector("[data-recency]").textContent = `Local collection check: ${date(database.checkedAt)}. Full integrity verification: ${date(database.verifiedAt)}. Release metadata check: ${date(database.releaseCheckedAt)}. Local checks inspect stored entries; they do not download or rehash the full collection.`;
  void showStorage(database);
}
function showDatabase(database) {
  if (database.state !== "checking") ++collectionRevision;
  // A newly verified completion in another tab is relevant recovery, unlike
  // a routine successful check of the snapshot that predates the failure.
  if (database.state === "available" && database.job?.stage === "complete" &&
      database.job.updated > collectionFailureAt) failures.delete("collection");
  if (database.state === "failure") failures.set("collection-read", database.reason || "Collection storage could not be read.");
  else if (database.state !== "checking") failures.delete("collection-read");
  if (database.job?.stage === "failed") failures.set("job", database.job.reason || "Collection operation failed.");
  else if (database.job?.stage === "complete" || database.active === null) failures.delete("job");
  collection = database;
  if (database.state === "available") databaseWasAvailable = true;
  const lost = databaseWasAvailable && database.state !== "available" && database.state !== "checking";
  const message = `Full puzzle database: ${{ checking: "checking", available: "available offline", unavailable: "unavailable", incomplete: "incomplete", incompatible: "incompatible", failure: "check failed" }[database.state] || "check failed"}. ${database.reason || "Checking cached full database resources locally…"} ${lost ? "Previously available offline data is no longer verified. An update, incomplete caching, or browser storage removal may have made it unavailable." : ""} Checking does not download the optional database.`;
  const summary = host.querySelector("[data-offline-database]");
  if (summary.textContent !== message) summary.textContent = message;
  if (database.state !== "checking") renderCollection(database);
  present();
  if (!canDisclose(database.descriptor) && database.state !== "checking" && !failures.size && !installationFailed && tools.state === "ready") {
    host.querySelector("[data-feedback]").textContent = database.descriptor?.format !== 1 && database.descriptor
      ? "The advertised collection needs a compatible Suite update. Existing local content is unchanged."
      : "Download size is unavailable. Use Check for collection updates in Advanced.";
  }
}
function show(result) {
  checking = result.state === "checking";
  if (result.state === "failure") failures.set("verification", "Local verification failed. Recheck or repair required resources.");
  else if (result.state !== "checking") failures.delete("verification");
  if (result.state === "ready") failures.delete("tools");
  tools = result;
  if (result.state !== "checking") host.querySelector("[data-rollback]").hidden = !result.previous;
  host.querySelector("[data-connectivity]").textContent = `${navigator.onLine ? "Online" : "Offline"} — connectivity is not offline readiness`;
  host.querySelector("[data-result]").textContent = {
    checking: "Checking required Tool resources locally…",
    ready: "All required Tool resources verified locally.",
    incomplete: `Required Tool resources are missing. ${result.installFailures ? "Some resources failed to cache during installation." : "Installation may be incomplete or browser storage may have been removed."}`,
    unavailable: "Local verification is unavailable. No controlling Suite service worker or browser support; readiness is not established.",
    failure: "Local verification failed. Browser storage could not be read or the worker did not respond; readiness is not established.",
  }[result.state];
  host.querySelector("[data-count]").textContent = result.total ? `${result.total - result.missing.length} of ${result.total} required resources available.` : "";
  host.querySelector("[data-missing]").replaceChildren(...(result.missing || []).map(path => {
    const item = document.createElement("li");
    item.textContent = path;
    return item;
  }));
  host.querySelector("[data-offline-sample]").textContent = `Sample puzzle index: ${result.sample || ({ ready: "available", incomplete: "incomplete" }[result.state]) || result.state}. Included in required Tool resources; separate from the full database.`;
  const database = result.database || { state: result.state === "checking" ? "checking" : result.state === "unavailable" ? "unavailable" : "failure", reason: "Full database availability is not established by Tool readiness." };
  showDatabase(database);
  // Extension boundary for optional database details (#16), not a download trigger.
  host.dispatchEvent(new CustomEvent("suite:tools-verified", { bubbles: true, detail: result }));
}
async function verify() {
  const id = ++generation;
  // Cached progress reads cannot overrule this full local entry check.
  // Only a newer collection operation can supersede its availability result.
  const databaseId = collectionGeneration;
  checking = true;
  if (tools.state === "checking") show({ state: "checking" });
  else present();
  if (!navigator.serviceWorker || !window.caches) return show({ state: "unavailable" });
   // Report the controlling build honestly while its replacement is staged.
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    if (id !== generation) return;
    host.querySelector("[data-update]").textContent = registration?.waiting
      ? "Update ready. Save your work and close every Suite tab to activate safely. The current complete Suite remains usable."
      : registration?.installing ? "Checking a Suite update; the current version remains usable." : installationFailed && navigator.serviceWorker.controller
        ? "Suite update failed verification. Your previous Suite remains active. Retry when connectivity is available." : "";
    host.querySelector("[data-activate]").hidden = !registration?.waiting;
  } catch {
    if (id === generation) show({ state: "failure" });
    return;
  }
  const controller = navigator.serviceWorker.controller;
  if (!controller) {
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      if (id === generation) show({ state: installationFailed ? "incomplete" : registration?.installing || registration?.waiting ? "checking" : "unavailable" });
    } catch {
      if (id === generation) show({ state: "failure" });
    }
    return;
  }
  await new Promise(resolve => {
  const channel = new MessageChannel();
  const timeout = setTimeout(() => {
    channel.port1.close();
    if (id === generation) show({ state: "failure" });
    resolve();
  }, 10000);
  channel.port1.onmessage = event => {
    clearTimeout(timeout);
    channel.port1.close();
    if (id === generation) {
      const result = event.data;
      if (databaseId !== collectionGeneration) result.database = collection;
      show(result);
    }
    resolve();
  };
  controller.postMessage({ type: "suite:verify-tools" }, [channel.port2]);
  });
}
button.addEventListener("click", () => {
  host.querySelector("[data-advanced]").open = false;
  for (const info of host.querySelectorAll(".suite-action button[aria-expanded]")) {
    info.setAttribute("aria-expanded", "false");
    document.getElementById(info.getAttribute("aria-controls")).hidden = true;
  }
  dialog.showModal();
  host.querySelector("#suite-offline-title").focus({ preventScroll: true });
  dialog.scrollTop = 0;
  verify();
});
host.querySelector("[data-recheck]").addEventListener("click", verify);
export function suiteCommand(type, options = {}, worker = navigator.serviceWorker?.controller) {
  return new Promise((resolve, reject) => {
    const controller = worker;
    if (!controller) return reject(new Error("No controlling Suite worker. Retry after installation."));
    const channel = new MessageChannel();
    const timeout = setTimeout(() => { channel.port1.close(); reject(new Error("Worker interrupted. Recheck locally before retrying.")); }, 300000);
    channel.port1.onmessage = event => {
      clearTimeout(timeout); channel.port1.close();
      event.data.state === "failure" ? reject(new Error(event.data.reason)) : resolve(event.data);
    };
    controller.postMessage({ type, ...options }, [channel.port2]);
  });
}
async function checkpointTransition() {
  const pending = [];
  window.dispatchEvent(new CustomEvent("offline-chess:checkpoint", { detail: { waitUntil: promise => pending.push(Promise.resolve(promise)) } }));
  if (!window.dispatchEvent(new Event("offline-chess:before-navigate", { cancelable: true })) ||
      (await Promise.all(pending)).some(result => result === false)) {
    throw new Error("Work is still saving or could not be checkpointed. Keep this Tool open, finish/stop the current operation and retry.");
  }
}
host.querySelector("[data-activate]").addEventListener("click", async () => {
  try {
    await checkpointTransition();
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration?.waiting) throw new Error("No staged update is ready.");
    transitionApproved = true;
    await suiteCommand("suite:activate", { confirmed: true }, registration.waiting);
  } catch (error) { transitionApproved = false; failures.set("suite", error.message); host.querySelector("[data-update]").textContent = error.message; present(); }
});
host.querySelector("[data-rollback]").addEventListener("click", async () => {
  try {
    await checkpointTransition();
    await suiteCommand("suite:rollback", { confirmed: true });
    location.reload();
  } catch (error) { failures.set("suite", error.message); host.querySelector("[data-update]").textContent = error.message; present(); }
});
async function collectionAction(type, options) {
  // A scheduling opportunity is not a new player intent. In particular it
  // must not cancel feedback from a pending explicit download or repair.
  const foreground = type === "suite:collection-foreground";
  const id = foreground ? collectionGeneration : ++collectionGeneration;
  const revision = ++collectionRevision;
  try {
    const result = await suiteCommand(type, options);
    if (id !== collectionGeneration || (foreground && revision !== collectionRevision)) return;
    if (type === "suite:collection-remove") failures.delete("job");
    if (result.job?.stage !== "failed" && type !== "suite:collection-foreground" && type !== "suite:collection-cancel") failures.delete("collection");
    if (result.state === "queued") {
      const status = await suiteCommand("suite:collection-status");
      if (id === collectionGeneration) showDatabase(status);
      return;
    }
    showDatabase(result);
    await verify();
  }
  catch (error) {
    if (id !== collectionGeneration || (foreground && revision !== collectionRevision)) return;
    collectionFailed(error);
    await verify();
    if (id !== collectionGeneration) return;
    host.querySelector("[data-collection-job]").textContent = error.message;
    present();
  }
}
host.querySelector("[data-download]").addEventListener("click", async () => {
  if (pendingDownload || !canDisclose(collectionDescriptor)) return;
  const release = collectionDescriptor.release;
  pendingDownload = true;
  renderCollection(collection);
  const progress = host.querySelector("[data-transfer-progress]");
  progress.tabIndex = -1; progress.focus();
  try {
    let persistence = "unsupported";
    try {
      if (navigator.storage?.persist) persistence = await navigator.storage.persist() ? "granted" : "denied";
    } catch { persistence = "unavailable"; }
    persistenceOutcome = persistence;
    let estimate;
    try { estimate = await navigator.storage?.estimate?.(); } catch { /* Show uncertainty. */ }
    host.querySelector("[data-storage]").textContent = `Persistent storage: ${persistence}. Approximate origin usage ${estimate?.usage ?? "unknown"} / quota ${estimate?.quota ?? "unknown"} bytes; these are estimates, not free disk space. Retaining an existing release requires additional replacement space.`;
    await collectionAction("suite:collection-download", { explicit: true, release });
  } catch (error) { collectionFailed(error); }
  finally {
    pendingDownload = false;
    renderCollection(collection); present();
    if (document.activeElement === progress) host.querySelector("[data-recheck]").focus();
  }
});
host.querySelector("[data-cancel-transfer]").addEventListener("click", () => collectionAction("suite:collection-cancel"));
host.querySelector("[data-repair-collection]").addEventListener("click", () => collectionAction("suite:collection-repair", { release: activeRelease }));
host.querySelector("[data-check-collections]").addEventListener("click", () => collectionAction("suite:collection-check"));
host.querySelector("[data-remove]").addEventListener("click", () => {
  host.querySelector("[data-remove-confirm]").hidden = false;
  host.querySelector("[data-remove-no]").focus();
});
host.querySelector("[data-remove-no]").addEventListener("click", () => {
  host.querySelector("[data-remove-confirm]").hidden = true;
  host.querySelector("[data-remove]").focus();
});
host.querySelector("[data-remove-yes]").addEventListener("click", () => {
  host.querySelector("[data-remove-confirm]").hidden = true;
  host.querySelector("[data-recheck]").focus();
  collectionAction("suite:collection-remove", { confirmed: true });
});
host.querySelector("[data-repair]").addEventListener("click", async () => {
  const controller = navigator.serviceWorker?.controller;
  if (!controller) {
    try { await navigator.serviceWorker?.register("/sw.js"); }
    catch { installationFailed = true; }
    return verify();
  }
  const channel = new MessageChannel();
  host.querySelector("[data-result]").textContent = "Repairing missing or invalid required resources…";
  host.querySelector("[data-feedback]").textContent = "Repairing missing or invalid required resources…";
  const timeout = setTimeout(() => {
    channel.port1.close();
    failures.set("tools", "Repair interrupted. Retry required-resource repair.");
    host.querySelector("[data-result]").textContent = "Repair interrupted; existing resources and personal data are preserved. Retry.";
    present();
  }, 60000);
  channel.port1.onmessage = event => {
    clearTimeout(timeout);
    channel.port1.close();
    if (event.data.state === "failure") {
      failures.set("tools", `Repair failed: ${event.data.reason}`);
      host.querySelector("[data-result]").textContent = `Repair failed: ${event.data.reason}. Existing data is preserved.`;
      present();
    } else { failures.delete("tools"); installationFailed = false; verify(); }
  };
  controller.postMessage({ type: "suite:repair-tools" }, [channel.port2]);
});
for (const event of ["online", "offline", "focus", "pageshow"]) window.addEventListener(event, verify);
document.addEventListener("visibilitychange", () => { if (!document.hidden) verify(); });
if (navigator.serviceWorker) {
  let progressTimer;
  navigator.serviceWorker.addEventListener("message", event => {
    if (event.data?.type === "suite:database-cache-changed") verify();
    if (event.data?.type === "suite:collection-progress" && !progressTimer) {
      progressTimer = setTimeout(async () => {
        progressTimer = null;
        const id = collectionGeneration;
        const request = ++statusRequest;
        const revision = collectionRevision;
        try {
          const result = await suiteCommand("suite:collection-status");
          if (id === collectionGeneration && request === statusRequest && revision === collectionRevision) showDatabase(result);
        }
        catch (error) {
          if (id === collectionGeneration && request === statusRequest && revision === collectionRevision) {
            failures.set("collection-read", error.message); present();
          }
        }
      }, 250);
    }
  });
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (transitionApproved) { location.reload(); return; }
    verify();
    collectionAction("suite:collection-foreground");
  });
  navigator.serviceWorker.register("/sw.js").then(registration => {
    const watchInstallation = () => {
      const worker = registration.installing;
      if (!worker) return;
      if (!navigator.serviceWorker.controller) show({ state: "checking" });
      worker.addEventListener("statechange", () => {
        if (worker.state === "redundant") installationFailed = true;
        else if (["installed", "activated"].includes(worker.state)) installationFailed = false;
        verify();
      });
    };
    registration.addEventListener("updatefound", watchInstallation);
    watchInstallation();
    verify();
    if (navigator.serviceWorker.controller) collectionAction("suite:collection-foreground");
  }).catch(() => show({ state: "failure" }));
}
window.addEventListener("online", () => collectionAction("suite:collection-foreground"));
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && navigator.onLine && navigator.serviceWorker?.controller) collectionAction("suite:collection-foreground");
});
// Cache Storage has no eviction event. Bound stale success while visible, and
// always verify again when details open or a page returns to the foreground.
setInterval(() => { if (!document.hidden) verify(); }, 15000);
verify();
