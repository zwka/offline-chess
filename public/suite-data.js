// This module is loaded before any Tool code in the assembled Suite. Personal
// backup operations require an exclusive lock; every Tool holds a shared lock.
export const PERSONAL_LOCK = "offline-chess:personal-data";
export const PERSONAL_DB = "offline-chess-personal-recovery-v1";
export const KEYS = {
  reader: ["offline-chess.reader.normal-study.v1", "offline-chess.reader.solution-study.v1"],
  generator: ["offline-chess.generator.activity.v1"],
  blind: ["offline-blind-chess.attempts.v1", "offline-blind-chess.activity.v1"],
  shared: ["offline-chess.theme.v1"],
};
const DATABASES = {
  reader: { name: "offline-pgn-reader-mobile", version: 3, stores: { library: null } },
  trainer: { name: "offline-woodpecker-trainer", version: 1, stores: { "puzzle-sets": "id", runs: "id" } },
  generator: { name: "offline-woodpecker-handoff", version: 1, stores: { inbox: "id" } },
};
export function openDatabase(descriptor) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(descriptor.name, descriptor.version);
    request.onupgradeneeded = () => {
      for (const [name, keyPath] of Object.entries(descriptor.stores)) {
        if (!request.result.objectStoreNames.contains(name)) {
          const store = request.result.createObjectStore(name, keyPath ? { keyPath } : undefined);
          if (name === "runs") store.createIndex("setId", "setId", { unique: false });
        }
      }
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error(`${descriptor.name} is blocked by another tab. Close other Suite tabs.`));
    request.onsuccess = () => {
      for (const name of Object.keys(descriptor.stores)) {
        if (!request.result.objectStoreNames.contains(name)) {
          request.result.close(); reject(new Error(`${descriptor.name} has an unsupported schema.`)); return;
        }
      }
      resolve(request.result);
    };
  });
}
export async function recoveryRecord(key, value, remove = false) {
  const db = await openDatabase({ name: PERSONAL_DB, version: 1, stores: { recovery: null } });
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction("recovery", value !== undefined || remove ? "readwrite" : "readonly");
      const store = tx.objectStore("recovery");
      const request = remove ? store.delete(key) : value === undefined ? store.get(key) : store.put(value, key);
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = tx.onabort = () => reject(tx.error || new Error("Personal recovery storage unavailable."));
    });
  } finally { db.close(); }
}
async function readToolDatabase(tool) {
  const descriptor = DATABASES[tool];
  const db = await openDatabase(descriptor);
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(Object.keys(descriptor.stores), "readonly");
      const result = {};
      for (const name of Object.keys(descriptor.stores)) {
        const store = tx.objectStore(name);
        const values = store.getAll(), keys = store.getAllKeys();
        values.onsuccess = () => { result[name] ||= {}; result[name].values = values.result; };
        keys.onsuccess = () => { result[name] ||= {}; result[name].keys = keys.result; };
      }
      tx.oncomplete = () => resolve(result);
      tx.onerror = tx.onabort = () => reject(tx.error || new Error(`${tool} could not be read.`));
    });
  } finally { db.close(); }
}
export async function readPersonalSections() {
  const result = {};
  for (const tool of ["reader", "generator", "blind", "trainer", "shared"]) {
    try {
      const local = Object.fromEntries((KEYS[tool] || []).map(key => [key, localStorage.getItem(key)]));
      result[tool] = { local, database: DATABASES[tool] ? await readToolDatabase(tool) : {} };
    } catch (error) { throw new Error(`${tool} backup failed: ${error.message}. No partial backup was offered.`); }
  }
  result.recovery = await recoveryRecord("alternatives") || { alternatives: [], imports: {} };
  return result;
}
async function writeSection(tool, section) {
  const descriptor = DATABASES[tool];
  if (descriptor) {
    const db = await openDatabase(descriptor);
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(Object.keys(descriptor.stores), "readwrite");
        for (const [name, keyPath] of Object.entries(descriptor.stores)) {
          const store = tx.objectStore(name);
          store.clear();
          const data = section.database[name];
          data.values.forEach((value, index) => keyPath ? store.put(value) : store.put(value, data.keys[index]));
        }
        tx.oncomplete = resolve;
        tx.onerror = tx.onabort = () => reject(tx.error || new Error(`${tool} write interrupted.`));
      });
    } finally { db.close(); }
  }
  for (const key of KEYS[tool] || []) {
    const value = section.local[key];
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  }
}
async function applySections(snapshot, selected) {
  for (const tool of selected) await writeSection(tool, snapshot[tool]);
  await recoveryRecord("alternatives", snapshot.recovery);
}
export async function recoverPersonalTransaction() {
  const journal = await recoveryRecord("journal");
  if (!journal) return;
  if (journal.version !== 1 || !["prepared", "committed"].includes(journal.phase) || !Array.isArray(journal.selected) ||
      !journal.selected.length || new Set(journal.selected).size !== journal.selected.length ||
      journal.selected.some(tool => !["reader", "generator", "blind", "trainer", "shared"].includes(tool))) {
    throw new Error("Unsupported personal restore journal. Keep this browser's data; repair/export with a compatible Suite.");
  }
  const { validateSections, personalFingerprint } = await import("./suite-backup.js");
  if (await personalFingerprint(journal.before) !== journal.beforeDigest ||
      await personalFingerprint(journal.after) !== journal.afterDigest) {
    throw new Error("Personal restore recovery integrity failed. No recovery writes were attempted. Preserve browser data and use a compatible repair/export.");
  }
  await validateSections(journal.before);
  await validateSections(journal.after);
  for (const tool of ["reader", "generator", "blind", "trainer", "shared"]) {
    if (!journal.before[tool] || !journal.after[tool] || (!journal.selected.includes(tool) &&
        await personalFingerprint(journal.before[tool]) !== await personalFingerprint(journal.after[tool]))) {
      throw new Error("Personal restore journal selection is inconsistent. No recovery writes were attempted. Preserve browser data and use compatible repair/export.");
    }
  }
  // Prepared means roll back, committed means finish. Idempotent writes and the
  // durable journal keep all readers blocked until one complete state is back.
  await applySections(journal.phase === "committed" ? journal.after : journal.before, journal.selected);
  await recoveryRecord("journal", undefined, true);
}
export async function commitPersonalSections(before, after, selected) {
  let binary = 0;
  const size = JSON.stringify({ before, after }, (_, value) => {
    if (value instanceof ArrayBuffer) { binary += value.byteLength; return { bytes: value.byteLength }; }
    return value;
  }).length + binary;
  let estimate;
  try { estimate = await navigator.storage?.estimate?.(); } catch { /* Refuse unsafe mutation. */ }
  if (!Number.isFinite(estimate?.quota) || !Number.isFinite(estimate?.usage) || estimate.quota - estimate.usage < size * 3 + 8 * 1024 ** 2) {
    throw new Error("Insufficient or unknown storage headroom for a safe restore and recovery copy. No personal data changed.");
  }
  const { personalFingerprint } = await import("./suite-backup.js");
  const journal = { version: 1, phase: "prepared", selected, before, after,
    beforeDigest: await personalFingerprint(before), afterDigest: await personalFingerprint(after) };
  await recoveryRecord("journal", journal);
  let committed = false;
  try {
    await applySections(after, selected);
    await recoveryRecord("journal", { ...journal, phase: "committed" });
    committed = true;
    await recoveryRecord("journal", undefined, true);
  } catch (error) {
    try { await recoverPersonalTransaction(); }
    catch { throw new Error(`Restore interrupted: ${error.message}. Recovery is pending; Tools remain blocked until recovery succeeds.`); }
    if (committed) return; // Cleanup failed after commit; recovery finished the post-state.
    throw new Error(`Restore failed and was rolled back: ${error.message}`);
  }
}
export async function withPersonalAccess(action, { waitForCheckpoint = false, checkpointSignal } = {}) {
  if (!navigator.locks) throw new Error("This browser cannot coordinate a safe personal backup/restore. Use a supported browser; existing Tool exports remain available.");
  const options = waitForCheckpoint ? { signal: AbortSignal.any([AbortSignal.timeout(10000), ...(checkpointSignal ? [checkpointSignal] : [])]) } : { ifAvailable: true };
  return navigator.locks.request(PERSONAL_LOCK, options, async lock => {
    if (!lock) throw new Error("Close other Suite tabs and return here after saving/pausing each Tool. No personal data was changed.");
    await recoverPersonalTransaction();
    return action();
  }).catch(error => {
    if (error.name === "TimeoutError" || error.name === "AbortError") throw new Error("A Tool could not checkpoint or pause. No partial backup was offered. Check other tabs for save errors, save/close them and retry.");
    throw error;
  });
}
