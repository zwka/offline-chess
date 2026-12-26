// Build injects CACHE, RESOURCES, PRECACHE_URLS and BUILT_COLLECTION.
// Required bytes are immutable per worker. Never search across Suite caches or
// put network-first responses into the controlling build.
const COMPLETE = "/.suite-complete";
const DATA_SCHEMA = 1;
const SUITE_CONTROL = "offline-chess-suite-control-v1";
const head = response => new Response(null, { status: response.status, headers: response.headers });
const hex = bytes => [...new Uint8Array(bytes)].map(byte => byte.toString(16).padStart(2, "0")).join("");
async function validResource(response, descriptor) {
  if (!response?.ok || response.type === "opaque") return false;
  const bytes = await response.arrayBuffer();
  return bytes.byteLength === descriptor.bytes && hex(await crypto.subtle.digest("SHA-256", bytes)) === descriptor.digest;
}
async function suiteState() {
  if (!(await caches.keys()).includes(SUITE_CONTROL)) return { active: CACHE, previous: null };
  const response = await (await caches.open(SUITE_CONTROL)).match("/state");
  return response ? response.json() : { active: CACHE, previous: null };
}
async function saveSuiteState(value) {
  await (await caches.open(SUITE_CONTROL)).put("/state", new Response(JSON.stringify(value)));
}
async function suiteTarget(name) {
  if (name === CACHE) return { name, resources: RESOURCES, schema: DATA_SCHEMA };
  if (!name || !(await caches.keys()).includes(name)) throw new Error("The selected Suite version is missing. Preserve personal data and repair or export.");
  const response = await (await caches.open(name)).match(COMPLETE);
  const metadata = response && await response.json();
  if (metadata?.schema !== DATA_SCHEMA || !metadata.resources) throw new Error("Safe rollback is unavailable for this personal-data schema. Keep your data and repair/export instead.");
  return { name, resources: metadata.resources, schema: metadata.schema };
}
async function requiredStatus(target = null) {
  const state = await suiteState();
  target ||= await suiteTarget(state.active);
  const paths = Object.keys(target.resources);
  const exists = (await caches.keys()).includes(target.name);
  const cache = exists ? await caches.open(target.name) : null;
  const missing = [];
  for (const path of paths) {
    const response = cache && await cache.match(path);
    if (!response?.ok || !await validResource(response, target.resources[path])) missing.push(path);
  }
  if (!missing.length && target.name === state.active && state.retired?.length) {
    // Retire only versions previously recorded as activated by this protocol.
    // Unknown legacy caches and any full-collection adoption sources survive.
    for (const name of state.retired) {
      if (name === state.active || name === state.previous || !/^offline-chess-suite-v1-[a-f0-9]{12}$/.test(name)) continue;
      if (!(await caches.keys()).includes(name)) continue;
      const old = await caches.open(name);
      if (await old.match("/woodpecker-generator/puzzle-index.generated.jsonl.gz")) continue;
      if (await old.match(COMPLETE)) await caches.delete(name);
    }
  }
  return {
    state: missing.length ? "incomplete" : "ready", missing, total: paths.length,
    previous: state.previous, build: target.name, sample: missing.some(path => /\/puzzle-index(?:-manifest\.json|\.jsonl)$/.test(path)) ? "incomplete" : "available",
  };
}
async function stageRequired(target = { name: CACHE, resources: RESOURCES }) {
  const cache = await caches.open(target.name);
  try {
    // Bounded concurrency and per-file memory, not one Promise per asset.
    for (const path of Object.keys(target.resources)) {
      const existing = await cache.match(path);
      if (existing && await validResource(existing.clone(), target.resources[path])) continue;
      const response = await fetch(path, { cache: "no-store" });
      if (!await validResource(response.clone(), target.resources[path])) throw new Error(`Required resource failed verification: ${path}`);
      await cache.put(path, response);
    }
    await cache.put(COMPLETE, new Response(JSON.stringify({ schema: DATA_SCHEMA, resources: target.resources, checked: Date.now() })));
  } catch (error) {
    // Do not remove an already controlling cache during a repair failure.
    throw error;
  }
}
self.addEventListener("install", event => {
  event.waitUntil(stageRequired().catch(async error => {
    // A failed, never-complete staging cache is not a recovery version. Do not
    // accumulate one per failed deployment, or touch legacy adoption sources.
    const cache = await caches.open(CACHE);
    if (!await cache.match(COMPLETE) && !await cache.match("/woodpecker-generator/puzzle-index.generated.jsonl.gz")) {
      await caches.delete(CACHE);
    }
    throw error;
  }));
  // Updates wait naturally. No skipWaiting: an outgoing view may have live work.
});
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const prior = await suiteState();
    await saveSuiteState({ active: CACHE, previous: prior.active !== CACHE ? prior.active : prior.previous, schema: DATA_SCHEMA,
      retired: [...new Set([...(prior.retired || []), ...(prior.active !== CACHE && prior.previous ? [prior.previous] : [])])] });
    await self.clients.claim();
  })());
});
async function notify(type = "suite:database-cache-changed") {
  for (const client of await self.clients.matchAll()) client.postMessage({ type });
}
self.addEventListener("message", event => {
  if (!event.ports[0] || !event.data?.type?.startsWith("suite:")) return;
  event.waitUntil((async () => {
    try {
      if (event.data.type === "suite:verify-tools") {
        const tools = await requiredStatus();
        let database;
        try { database = await collectionStatus(); }
        catch (error) { database = { state: "failure", reason: `Collection storage could not be read: ${error.message}. Tool resources are reported separately.` }; }
        event.ports[0].postMessage({ ...tools, database });
      } else if (event.data.type === "suite:repair-tools") {
        await stageRequired(await suiteTarget((await suiteState()).active));
        event.ports[0].postMessage(await requiredStatus());
      } else if (["suite:activate", "suite:rollback"].includes(event.data.type)) {
        if (!self.navigator.locks) throw new Error("Safe coordinated reload is unsupported. Save work and close every Suite tab to activate naturally.");
        await self.navigator.locks.request("offline-chess:personal-data", { mode: "shared", ifAvailable: true }, async lock => {
          if (!lock) throw new Error("Personal restore/recovery blocks this transition. Complete recovery before reloading.");
          if (event.data.confirmed !== true) throw new Error("Checkpoint and explicit transition approval required.");
          const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
          if (clients.length !== 1 || clients[0].id !== event.source?.id) throw new Error("Another Suite tab blocks the transition. Save/close other Suite tabs, then retry.");
          const state = await suiteState();
          const target = await suiteTarget(event.data.type === "suite:rollback" ? state.previous : CACHE);
          const status = await requiredStatus(target);
          if (status.state !== "ready") throw new Error("The target Suite is incomplete. Retry targeted repair; personal data is unchanged.");
          // Current personal schemas must stay additive/reversible while this
          // previous-version window exists. Unknown schemas fail closed above.
          if (event.data.type === "suite:rollback") {
            await saveSuiteState({ ...state, active: target.name, previous: state.active, schema: DATA_SCHEMA });
          }
          event.ports[0].postMessage({ state: "ready" });
          if (event.data.type === "suite:activate") await self.skipWaiting();
        });
      } else {
        event.ports[0].postMessage(await collectionCommand(event.data));
      }
    } catch (error) {
      event.ports[0].postMessage({ state: "failure", reason: error.message });
    }
  })());
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if (!["GET", "HEAD"].includes(request.method)) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname === "/sw.js") return;
  event.respondWith((async () => {
    if (isCollectionPath(url.pathname)) return collectionResponse(request, event.clientId);
    const target = await suiteTarget((await suiteState()).active);
    let path = url.pathname;
    if (request.mode === "navigate" && !target.resources[path]) {
      const tool = ["/blind-chess/", "/pgn-reader/", "/woodpecker-generator/", "/woodpecker-trainer/"]
        .find(prefix => path === prefix.slice(0, -1) || path.startsWith(prefix));
      path = tool || "/";
    }
    if (target.resources[path]) {
      const cache = (await caches.keys()).includes(target.name) ? await caches.open(target.name) : null;
      const response = cache && await cache.match(path);
      // Fail closed rather than mix a new deployment into an old controller.
      return response ? request.method === "HEAD" ? head(response) : response : new Response("Required resource missing. Open Offline readiness and repair.", { status: 503 });
    }
    try { return await fetch(request); }
    catch { return new Response("Offline", { status: 503 }); }
  })());
});

// Collection lifecycle is appended by the build.
