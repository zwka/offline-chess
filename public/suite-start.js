import { PERSONAL_LOCK, recoverPersonalTransaction, recoveryRecord } from "./suite-data.js";

const entry = document.querySelector("script[data-suite-entry]")?.dataset.suiteEntry;
document.documentElement.style.visibility = "hidden";
async function loadTool() {
  await import(entry);
  window.__suiteReady = true;
  for (const input of window.__suitePendingFiles || []) {
    if (input.isConnected) input.dispatchEvent(new Event("change", { bubbles: true }));
  }
  window.__suitePendingFiles = [];
  document.documentElement.style.visibility = "";
  if (typeof BroadcastChannel === "function") {
    const checkpoints = new BroadcastChannel("offline-chess:personal-checkpoint");
    let checkpointing = false;
    checkpoints.onmessage = async event => {
      if (event.data?.type !== "checkpoint" || checkpointing) return;
      checkpointing = true;
      try {
        const pending = [];
        window.dispatchEvent(new CustomEvent("offline-chess:checkpoint", { detail: { waitUntil: promise => pending.push(Promise.resolve(promise)) } }));
        const allowed = window.dispatchEvent(new Event("offline-chess:before-navigate", { cancelable: true }));
        if (!allowed || (await Promise.all(pending)).some(result => result === false)) throw new Error("Tool checkpoint failed.");
        // Unload Tool code before releasing its lease. A passive cover page
        // cannot continue a timer, async edit, or write during the backup.
        location.replace(`/personal-checkpoint.html?return=${encodeURIComponent(location.pathname + location.search)}`);
      } catch {
        checkpointing = false;
        checkpoints.postMessage({ type: "checkpoint-failed", tool: location.pathname });
      }
    };
  }
}
async function start() {
  if (!navigator.locks) {
    if (await recoveryRecord("journal")) throw new Error("Restore recovery requires a browser with coordinated storage support.");
    return loadTool();
  }
  // Retry the shared lease if an interrupted restore was found after queuing.
  while (true) {
    if (await recoveryRecord("journal")) {
      await navigator.locks.request(PERSONAL_LOCK, async () => recoverPersonalTransaction());
    }
    let retry = false;
    await new Promise((started, failed) => {
      navigator.locks.request(PERSONAL_LOCK, { mode: "shared" }, async () => {
        if (await recoveryRecord("journal")) { retry = true; started(); return; }
        let release;
        const lifetime = new Promise(resolve => { release = resolve; });
        window.addEventListener("pagehide", () => release(), { once: true });
        window.addEventListener("pageshow", event => {
          if (event.persisted) {
            document.documentElement.style.visibility = "hidden";
            location.reload();
          }
        });
        await loadTool();
        started();
        await lifetime;
      }).catch(failed);
    });
    if (!retry) return;
  }
}
start().catch(error => {
  const message = document.createElement("p");
  message.setAttribute("role", "alert");
  message.textContent = `Personal-data recovery unavailable: ${error.message}. Your data has not been cleared. Reload to try again after closing other Suite tabs, or use a compatible Suite.`;
  const landing = document.createElement("a");
  landing.href = "/"; landing.textContent = "Offline Chess";
  const heading = document.createElement("h1"); heading.append(landing);
  document.body.replaceChildren(heading, message);
  document.documentElement.style.visibility = "";
});
