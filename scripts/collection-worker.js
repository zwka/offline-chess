// Independent collection storage. SHA-256 is provided by Web Crypto, one bounded
// chunk at a time. The trusted same-origin descriptor binds ordered chunk hashes
// to the release; no custom hash implementation or signature scheme is used.
const COLLECTION_DB = "offline-chess-collections-v1";
const INDEX_PATH = "/woodpecker-generator/puzzle-index.generated.jsonl.gz";
const MANIFEST_PATH = "/woodpecker-generator/puzzle-index.generated-manifest.json";
let collectionDB;
let lastCollectionRead;
let transferController;
let transferJobId;
const transferSignals = typeof BroadcastChannel === "function" ? new BroadcastChannel("offline-chess:collection-control") : null;
if (transferSignals) transferSignals.onmessage = event => {
  if (event.data?.type === "pause" && event.data.id === transferJobId) transferController?.abort();
};
function openCollections() {
  return collectionDB ||= new Promise((resolve, reject) => {
    const request = indexedDB.open(COLLECTION_DB, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("meta");
      request.result.createObjectStore("chunks");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function collectionStore(store, mode, action) {
  const db = await openCollections();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    let request;
    try { request = action(tx.objectStore(store)); }
    catch (error) { tx.abort(); reject(error); return; }
    tx.oncomplete = () => resolve(request?.result);
    tx.onerror = tx.onabort = () => reject(tx.error || new Error("Collection storage write interrupted"));
  });
}
const readMeta = key => collectionStore("meta", "readonly", store => store.get(key));
const writeMeta = (key, value) => collectionStore("meta", "readwrite", store => store.put(value, key));
const readChunk = (release, index) => collectionStore("chunks", "readonly", store => store.get(`${release}:${index}`));
const chunkSize = value => value instanceof Blob ? value.size : value?.byteLength;
const chunkBuffer = value => value instanceof Blob ? value.arrayBuffer() : Promise.resolve(value);
const chunkKey = (descriptor, index) => `${descriptor.release}:${index}`;
function validateRelease(value) {
  const validDigest = text => typeof text === "string" && /^[a-f0-9]{64}$/.test(text);
  if (!value || value.kind !== "suite-collection-release" || value.schemaVersion !== 1 ||
      value.collectionId !== "lichess" || !validDigest(value.release) || !validDigest(value.digest) ||
      value.release !== value.digest || !Number.isSafeInteger(value.bytes) || value.bytes <= 0 ||
      value.bytes > 4 * 1024 ** 3 || !Array.isArray(value.chunks) || !value.chunks.length ||
      value.chunks.length > 65536 || value.chunks.some(chunk => !Number.isInteger(chunk.bytes) ||
        chunk.bytes <= 0 || chunk.bytes > 1024 * 1024 || !validDigest(chunk.digest)) ||
      value.chunks.reduce((total, chunk) => total + chunk.bytes, 0) !== value.bytes ||
      value.manifest?.kind !== "puzzle-index-manifest" || value.manifest.schemaVersion !== 1 ||
      !Number.isSafeInteger(value.manifest.recordCount) || value.manifest.recordCount < 1 ||
      !Array.isArray(value.manifest.themes) || !value.manifest.source?.snapshot) {
    throw new Error("Invalid collection release descriptor; no collection data changed.");
  }
  const url = new URL(value.url, self.location.origin);
  const immutable = url.pathname === `/collection-payloads/${value.release}.jsonl.gz` && !url.search;
  const legacyIdentityURL = url.pathname === INDEX_PATH && url.searchParams.get("release") === value.release;
  if (url.origin !== self.location.origin || (!immutable && !legacyIdentityURL) || url.hash || url.username || url.password) {
    throw new Error("Collection payload must use its same-origin release URL.");
  }
  return value;
}
function isCollectionPath(path) {
  return path === INDEX_PATH || path === MANIFEST_PATH || /^\/collection-payloads\/[a-f0-9]{64}\.jsonl\.gz$/.test(path);
}
async function checkedDescriptor() {
  const stored = await readMeta("latest");
  return stored || BUILT_COLLECTION;
}
async function collectionStatus(checkBytes = true) {
  const active = await readMeta("active");
  let job = await readMeta("job");
  if (["queued", "downloading", "verifying"].includes(job?.stage) && self.navigator.locks?.query) {
    const locks = await self.navigator.locks.query();
    if (!locks.held.some(lock => lock.name === "offline-chess:collection:lichess")) {
      job = { ...job, stage: "paused", reason: "The previous transfer was interrupted. Retry to resume verified checkpoints safely." };
      await writeMeta("job", job);
    }
  }
  const descriptor = await checkedDescriptor();
  const migration = await readMeta("migration");
  let state = "unavailable";
  let reason = "The optional full database has not been explicitly installed. Sample generation remains available.";
  if (active) {
    if (active.format !== 1) {
      state = "incompatible"; reason = "The local release requires a compatible Suite update.";
    } else {
      let complete = lastCollectionRead?.release === active.release ? lastCollectionRead.complete : null;
      if (checkBytes || complete === null) {
        complete = true;
        for (let i = 0; i < active.chunks.length; i++) {
          const chunk = await readChunk(active.release, i);
          if (!chunk || chunkSize(chunk) !== active.chunks[i].bytes) { complete = false; break; }
        }
        lastCollectionRead = { release: active.release, complete };
      }
      state = complete ? "available" : "incomplete";
      reason = complete ? `Verified local release ${active.release.slice(0, 12)}. Browser storage can still be evicted.`
        : "Previously installed collection bytes are missing or unreadable. Retry the download to repair; personal work is unchanged.";
    }
  }
  if (descriptor?.format !== 1 && descriptor) reason += " A newer release requires a Suite update; the compatible local release remains usable.";
  if (migration?.reason && !active) reason += ` ${migration.reason}`;
  const schedule = await readMeta("schedule");
  // Blob sizes are metadata reads, not full-payload hashing or network probes.
  const stored = await collectionStore("chunks", "readonly", store => store.getAll());
  const storedBytes = stored.reduce((total, chunk) => total + (chunkSize(chunk) || 0), 0);
  const activeBytes = active?.bytes || 0;
  return { state, reason, active: active?.release, descriptor, job,
    checkedAt: Date.now(), verifiedAt: active?.verifiedAt || null, releaseCheckedAt: schedule?.checked || null,
    storage: { activeBytes, storedBytes, retainedBytes: Math.max(0, storedBytes - activeBytes),
      candidateBytes: descriptor?.bytes || 0, safetyBytes: Math.max(8 * 1024 ** 2, Math.ceil((descriptor?.bytes || 0) * .1)) } };
}
function payloadStream(descriptor) {
  let index = 0;
  return new ReadableStream({
    async pull(controller) {
      try {
        if (index === descriptor.chunks.length) { controller.close(); return; }
        const bytes = await readChunk(descriptor.release, index);
        if (!bytes || chunkSize(bytes) !== descriptor.chunks[index].bytes) throw new Error("Collection bytes missing. Recheck local readiness.");
        index++;
        controller.enqueue(new Uint8Array(await chunkBuffer(bytes)));
      } catch (error) { controller.error(error); }
    },
  }, { highWaterMark: 1 });
}
async function pinDescriptor(clientId, release) {
  const db = await openCollections();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("meta", "readwrite");
    const meta = tx.objectStore("meta");
    let descriptor;
    const request = meta.get(release ? `verified:${release}` : "active");
    request.onsuccess = () => {
      descriptor = request.result;
      if (clientId && descriptor) meta.put({ release: descriptor.release, time: Date.now() }, `pin:${clientId}`);
    };
    tx.oncomplete = () => resolve(descriptor);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}
async function retireCollections() {
  // Called only while holding the transfer/removal lock. Metadata and payload
  // deletion share a transaction with pointer/pin reads, so readers cannot pin
  // a version between the liveness decision and deletion.
  const clients = new Set((await self.clients.matchAll({ includeUncontrolled: true })).map(client => client.id));
  const db = await openCollections();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(["meta", "chunks"], "readwrite");
    const meta = tx.objectStore("meta"), chunks = tx.objectStore("chunks");
    const keys = meta.getAllKeys(), values = meta.getAll(), chunkKeys = chunks.getAllKeys();
    let ready = 0;
    const prune = () => {
      if (++ready !== 3) return;
      const records = new Map(keys.result.map((key, index) => [key, values.result[index]]));
      const retained = new Set([records.get("active")?.release, records.get("job")?.release].filter(Boolean));
      for (const [key, value] of records) if (typeof key === "string" && key.startsWith("pin:")) {
        if (clients.has(key.slice(4)) || Date.now() - value.time < 60000) retained.add(value.release);
        else meta.delete(key);
      }
      for (const [key, value] of records) if (typeof key === "string" && key.startsWith("verified:") && !retained.has(value.release)) meta.delete(key);
      for (const key of chunkKeys.result) {
        if (typeof key === "string" && /^[a-f0-9]{64}:\d+$/.test(key) && !retained.has(key.split(":")[0])) chunks.delete(key);
      }
    };
    keys.onsuccess = values.onsuccess = chunkKeys.onsuccess = prune;
    tx.oncomplete = resolve; tx.onerror = tx.onabort = () => reject(tx.error);
  });
}
async function collectionResponse(request, clientId) {
  const url = new URL(request.url);
  const pinned = /^\/collection-payloads\/([a-f0-9]{64})\.jsonl\.gz$/.exec(url.pathname)?.[1] || url.searchParams.get("release");
  const descriptor = await pinDescriptor(clientId, pinned);
  if (!descriptor || descriptor.format !== 1) return new Response(request.method === "HEAD" ? null : "Explicit collection download required. Sample generation remains available.", { status: 404 });
  if (url.pathname === MANIFEST_PATH) {
    return new Response(request.method === "HEAD" ? null : JSON.stringify(descriptor.manifest), {
      headers: { "Content-Type": "application/json", "X-Suite-Collection-Release": descriptor.release },
    });
  }
  // HEAD is a cheap local existence check, never a network warming operation.
  const status = await collectionStatus();
  if (!pinned && status.state !== "available") return new Response(request.method === "HEAD" ? null : "Collection missing. Open Offline readiness to repair.", { status: 503 });
  return new Response(request.method === "HEAD" ? null : payloadStream(descriptor), {
    headers: { "Content-Type": "application/gzip", "Content-Length": String(descriptor.bytes), "ETag": `"${descriptor.release}"` },
  });
}
async function setJob(job) {
  const current = await readMeta("job");
  if (job.id && current?.id === job.id && current.cancelled && !["complete", "failed"].includes(job.stage)) {
    job = { ...job, cancelled: true, stage: "paused", reason: current.reason };
  }
  await writeMeta("job", { ...job, updated: Date.now() });
  await notify("suite:collection-progress");
}
async function validateFormat(descriptor) {
  const reader = payloadStream(descriptor).pipeThrough(new DecompressionStream("gzip")).pipeThrough(new TextDecoderStream("utf-8", { fatal: true })).getReader();
  let pending = "", count = 0;
  const record = line => {
    if (!line.trim()) return;
    const puzzle = JSON.parse(line);
    if (typeof puzzle.id !== "string" || !puzzle.id || typeof puzzle.fen !== "string" || !puzzle.fen ||
        !Array.isArray(puzzle.moves) || puzzle.moves.length < 2 ||
        puzzle.moves.some(move => typeof move !== "string" || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move)) ||
        ![puzzle.rating, puzzle.ratingDeviation, puzzle.nbPlays].every(number => Number.isSafeInteger(number) && number >= 0) ||
        !Number.isInteger(puzzle.popularity) || puzzle.popularity < -100 || puzzle.popularity > 100 ||
        !Array.isArray(puzzle.themes) || !puzzle.themes.length || puzzle.themes.some(theme => typeof theme !== "string" || !theme) ||
        !Array.isArray(puzzle.openingTags) || puzzle.openingTags.some(tag => typeof tag !== "string" || !tag) ||
        (puzzle.dailyDate !== null && typeof puzzle.dailyDate !== "string") ||
        typeof puzzle.gameUrl !== "string" || !URL.canParse(puzzle.gameUrl)) throw new Error("Collection puzzle format is invalid.");
    if (++count > descriptor.manifest.recordCount) throw new Error("Collection record count exceeds its manifest.");
  };
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      pending += value;
      let newline;
      while ((newline = pending.indexOf("\n")) !== -1) {
        record(pending.slice(0, newline)); pending = pending.slice(newline + 1);
      }
      if (pending.length > 1024 * 1024) throw new Error("Collection record exceeds the supported size.");
    }
    if (pending) record(pending);
    if (count !== descriptor.manifest.recordCount) throw new Error("Collection manifest record count does not match the payload.");
  } finally { await reader.cancel().catch(() => {}); }
}
async function storagePreflight(descriptor, explicit) {
  let estimate;
  try { estimate = await self.navigator.storage?.estimate?.(); } catch { /* Uncertain, not unlimited. */ }
  const demand = descriptor.bytes + Math.max(8 * 1024 ** 2, Math.ceil(descriptor.bytes * .1));
  if (Number.isFinite(estimate?.quota) && Number.isFinite(estimate?.usage)) {
    if (estimate.quota - estimate.usage < demand) throw new Error(`Insufficient space. Approximately ${demand} extra bytes are needed; keep the existing snapshot, free space or export personal backup.`);
  } else if (!explicit) throw new Error("Storage estimate unavailable. Explicitly retry this release to approve an uncertain-space attempt.");
}
async function installCollection(descriptor, { explicit = false, legacy = null } = {}) {
  validateRelease(descriptor);
  if (descriptor.format !== 1) throw new Error("This collection release requires a Suite update. Your compatible local snapshot is unchanged.");
  if (!self.navigator.locks) throw new Error("Coordinated collection downloads are unsupported in this browser; no unsafe concurrent transfer was started.");
  return self.navigator.locks.request("offline-chess:collection:lichess", { ifAvailable: true }, async lock => {
    if (!lock) return { state: "queued", reason: "Another tab owns the collection transfer." };
    const active = await readMeta("active");
    if (active?.release === descriptor.release) {
      if (active.bytes !== descriptor.bytes || active.format !== descriptor.format ||
          active.chunks.length !== descriptor.chunks.length ||
          active.chunks.some((chunk, i) => chunk.bytes !== descriptor.chunks[i].bytes || chunk.digest !== descriptor.chunks[i].digest)) {
        throw new Error("A supposedly immutable release descriptor changed. The active snapshot is unchanged; check release metadata or update the Suite.");
      }
      if (!explicit && (await collectionStatus()).state === "available") return collectionStatus();
    }
    let job = { id: crypto.randomUUID(), release: descriptor.release, stage: "queued", bytes: 0, total: descriptor.bytes, cancelled: false };
    transferController = new AbortController();
    transferJobId = job.id;
    await setJob(job);
    try {
      // Reclaim only superseded unpinned staging before estimating headroom.
      // Otherwise old failed candidates can prevent a safe replacement forever.
      await retireCollections();
      await storagePreflight(descriptor, explicit);
      if (explicit) await writeMeta("consent", true);
      else if (!legacy && !await readMeta("consent")) throw new Error("First collection download requires explicit confirmation.");
      // Safe checkpoint: only fully hashed chunks are durable. A terminated
      // writer cannot promote an unverified response. Web Locks fence owners.
      let offset = 0, start = 0;
      if (!legacy) for (; start < descriptor.chunks.length; start++) {
        const bytes = await readChunk(descriptor.release, start);
        if (!bytes || chunkSize(bytes) !== descriptor.chunks[start].bytes ||
            hex(await crypto.subtle.digest("SHA-256", await chunkBuffer(bytes))) !== descriptor.chunks[start].digest) break;
        offset += chunkSize(bytes);
      }
      let response, reader;
      if (start < descriptor.chunks.length) {
        const prior = await readMeta(`validator:${descriptor.release}`);
        const headers = offset && prior ? { Range: `bytes=${offset}-`, "If-Range": prior } : {};
        if (offset && !prior) { start = 0; offset = 0; job.reason = "Server validator unavailable; safely restarting this release."; }
        response = legacy || await fetch(descriptor.url, { cache: "no-store", headers, signal: transferController.signal });
        if (offset) {
          const expected = `bytes ${offset}-${descriptor.bytes - 1}/${descriptor.bytes}`;
          if (response.status !== 206 || response.headers.get("Content-Range") !== expected || response.headers.get("ETag") !== prior) {
            await response.body?.cancel().catch(() => {});
            start = 0; offset = 0;
            job.reason = "Range or validator changed; safely restarting without joining different content.";
            response = await fetch(descriptor.url, { cache: "no-store", signal: transferController.signal });
          }
        }
        if (!response.ok || (!offset && response.status !== 200) || !response.body) throw new Error("Collection download failed. Retry when connectivity is available.");
        const validator = response.headers.get("ETag");
        if (validator && !validator.startsWith("W/")) await writeMeta(`validator:${descriptor.release}`, validator);
        reader = response.body.getReader();
      }
      job = { ...job, stage: "downloading", bytes: offset };
      await setJob(job);
      let remainder = new Uint8Array(0);
      try {
        for (let index = start; index < descriptor.chunks.length; index++) {
          const expected = descriptor.chunks[index];
          const buffer = new Uint8Array(expected.bytes);
          let filled = 0;
          while (filled < buffer.length) {
            if ((await readMeta("job"))?.cancelled) throw new Error("Download paused by you. Retry or wait for the next eligible check; your local snapshot is unchanged.");
            if (!remainder.length) {
              const part = await reader.read();
              if (part.done) throw new Error("Collection download interrupted before the expected size. Retry to resume safely.");
              remainder = part.value;
            }
            const take = Math.min(buffer.length - filled, remainder.length);
            buffer.set(remainder.subarray(0, take), filled);
            remainder = remainder.subarray(take); filled += take;
          }
          if (hex(await crypto.subtle.digest("SHA-256", buffer)) !== expected.digest) throw new Error("Collection integrity verification failed. The active snapshot was not replaced.");
          await collectionStore("chunks", "readwrite", store => store.put(new Blob([buffer]), chunkKey(descriptor, index)));
          job.bytes += buffer.byteLength;
          await setJob(job);
        }
        if (reader && (remainder.length || !(await reader.read()).done)) throw new Error("Collection exceeds its expected byte size.");
      } finally { await reader?.cancel().catch(() => {}); }
      if ((await readMeta("job"))?.cancelled) throw new Error("Download paused by you before promotion.");
      job.stage = "verifying"; await setJob(job);
      await validateFormat(descriptor);
      if ((await readMeta("job"))?.cancelled) throw new Error("Download paused by you before promotion.");
      const db = await openCollections();
      await new Promise((resolve, reject) => {
        const tx = db.transaction("meta", "readwrite");
        const meta = tx.objectStore("meta");
        try {
          const verified = { ...descriptor, verifiedAt: Date.now() };
          meta.put(verified, `verified:${descriptor.release}`);
          meta.put(verified, "active");
          meta.put(true, "consent");
          meta.put({ ...job, stage: "complete", updated: Date.now() }, "job");
        } catch (error) { tx.abort(); reject(error); return; }
        tx.oncomplete = resolve; tx.onabort = tx.onerror = () => reject(tx.error);
      });
      await notify();
      try { await retireCollections(); } catch { /* A cleanup failure does not undo a verified commit. */ }
      return collectionStatus();
    } catch (error) {
      const cancelled = (await readMeta("job"))?.cancelled;
      await setJob({ ...job, stage: cancelled ? "paused" : "failed", cancelled, reason: cancelled ? "Download paused by you. The active local snapshot is unchanged." : error.message });
      throw error;
    } finally {
      transferController = null;
      transferJobId = null;
    }
  });
}
async function collectionCommand(command) {
  if (command.type === "suite:collection-status") return collectionStatus(false);
  if (command.type === "suite:collection-foreground" || command.type === "suite:collection-check") {
    if (!self.navigator.locks) return collectionStatus();
    return self.navigator.locks.request("offline-chess:collection:schedule", { ifAvailable: true }, async lock => {
      if (!lock) return collectionStatus();
      await adoptLegacyCollection();
      // Merely opening readiness never calls this command. Foreground entry,
      // reconnect, or a distinct explicit check own scheduling.
       const explicit = command.type === "suite:collection-check";
      const schedule = await readMeta("schedule") || {};
      if (!self.navigator.onLine || (!explicit && Date.now() < (schedule.next || 0))) return collectionStatus();
      // Metadata checks before consent are explicit only.
      if (!explicit && !await readMeta("consent")) return collectionStatus();
      try {
        const response = await fetch("/collection-release.json", { cache: "no-store" });
        if (!response.ok) throw new Error("Release metadata unavailable. The local snapshot remains usable.");
        const text = await response.text();
        if (text.length > 8 * 1024 * 1024) throw new Error("Release metadata exceeds its size limit.");
        const value = JSON.parse(text);
        await writeMeta("schedule", { checked: Date.now(), next: Date.now() + 86400000, failures: 0 });
        if (!value) return collectionStatus();
        const descriptor = validateRelease(value);
        await writeMeta("latest", descriptor);
        await adoptLegacyCollection();
        // Fresh valid metadata can resolve an old metadata failure (or a
        // withdrawn candidate), but never a failed repair of this same release.
        const priorJob = await readMeta("job");
        const local = await collectionStatus();
        if (priorJob?.stage === "failed" && priorJob.release !== descriptor.release &&
            local.state === "available" && local.active === descriptor.release) {
          await setJob({ release: descriptor.release, stage: "complete", bytes: descriptor.bytes,
            total: descriptor.bytes, reason: "Release metadata checked; the installed snapshot remains verified." });
        }
        if (descriptor.format !== 1) {
          await setJob({ release: descriptor.release, stage: "incompatible", reason: "Update the Suite to use the new release. The compatible local snapshot is retained." });
        } else if (await readMeta("consent")) {
          const job = await readMeta("job");
           const stillCancelled = !explicit && job?.cancelled && job.release === descriptor.release && Date.now() < (schedule.next || 0);
          if (!stillCancelled) await installCollection(descriptor);
        }
        return collectionStatus();
      } catch (error) {
        const failures = Math.min(3, (schedule.failures || 0) + 1);
        await writeMeta("schedule", { checked: Date.now(), next: Date.now() + (failures >= 3 ? 86400000 : failures * 60000), failures });
        // A failed candidate must not erase the old availability status.
        const existing = await readMeta("job");
        if (!["failed", "paused"].includes(existing?.stage)) await setJob({ stage: "failed", reason: error.message });
        return collectionStatus();
      }
    });
  }
  if (command.type === "suite:collection-download") {
    if (command.explicit !== true) throw new Error("Explicit download confirmation is required.");
    const descriptor = await checkedDescriptor();
    if (!descriptor || descriptor.release !== command.release) throw new Error("Release changed. Review the download confirmation again.");
    return installCollection(descriptor, { explicit: true });
  }
  if (command.type === "suite:collection-repair") {
    const descriptor = await readMeta("active");
    if (!descriptor || command.release !== descriptor.release) throw new Error("The selected local release changed. Recheck before repairing.");
    return installCollection(descriptor, { explicit: true });
  }
  if (command.type === "suite:collection-cancel") {
    const job = await readMeta("job");
    if (job) await writeMeta("job", { ...job, cancelled: true, stage: "paused", reason: "Paused by you; explicit Retry or the next eligible scheduled check can resume." });
    transferController?.abort();
    transferSignals?.postMessage({ type: "pause", id: job?.id });
    await writeMeta("schedule", { checked: Date.now(), next: Date.now() + 86400000, failures: 0 });
    await notify();
    return collectionStatus();
  }
  if (command.type === "suite:collection-remove") {
    if (command.confirmed !== true) throw new Error("Separate collection removal confirmation required.");
    if (!self.navigator.locks) throw new Error("Safe collection removal is unsupported.");
    return self.navigator.locks.request("offline-chess:collection:lichess", { ifAvailable: true }, async lock => {
      if (!lock) throw new Error("Pause the active transfer and retry removal after it stops.");
      // Retained verified releases may have pinned readers. Clear eligibility
      // and active availability, not personal stores or in-flight readers.
      const db = await openCollections();
      await new Promise((resolve, reject) => {
        const tx = db.transaction("meta", "readwrite"), meta = tx.objectStore("meta");
        try { meta.put(null, "active"); meta.put(false, "consent"); meta.put(null, "job"); }
        catch (error) { tx.abort(); reject(error); return; }
        tx.oncomplete = resolve; tx.onabort = tx.onerror = () => reject(tx.error);
      });
      await retireCollections();
      await notify(); return collectionStatus();
    });
  }
  throw new Error("Unknown Suite command.");
}
async function adoptLegacyCollection() {
  if (await readMeta("active") || await readMeta("consent")) return;
  const descriptor = await checkedDescriptor();
  const names = (await caches.keys()).filter(name => /^offline-chess-suite-v1-[a-f0-9]{12}$/.test(name));
  for (const name of names) {
    const cache = await caches.open(name);
    const payload = await cache.match(INDEX_PATH);
    if (!payload) continue;
    if (!descriptor) {
      await writeMeta("migration", { reason: "Legacy bytes retained. Authoritative release metadata is needed before adoption; use Check for collection updates when online." });
      return;
    }
    try {
      validateRelease(descriptor);
      if (descriptor.format !== 1) throw new Error("Legacy collection requires a compatible Suite.");
      const manifest = await cache.match(MANIFEST_PATH);
      if (!manifest?.ok || !payload.ok || JSON.stringify(await manifest.json()) !== JSON.stringify(descriptor.manifest)) {
        throw new Error("Legacy collection manifest does not match the known release.");
      }
      // installCollection hashes every actual chunk, checks EOF and format,
      // then atomically commits. Original cache is never deleted on failure.
      await installCollection(descriptor, { legacy: payload });
      await writeMeta("migration", { reason: "Verified legacy collection adopted without downloading its body." });
      return;
    } catch (error) {
      await writeMeta("migration", { reason: `Legacy bytes retained, not yet verified: ${error.message}` });
    }
  }
}
