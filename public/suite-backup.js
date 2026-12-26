import { KEYS, readPersonalSections, withPersonalAccess, commitPersonalSections } from "./suite-data.js";
import { parseSnapshot, parseActivity, parseActivitySnapshot, AttemptSchema, parseRun, parsePuzzleSet, computePuzzleSetHash, validatePuzzleSet, decodeSolutionStudy, solutionLineIdentity, canStudySolution } from "./suite-validation.js";

export const SECTION_NAMES = ["reader", "generator", "blind", "trainer", "shared"];
const LIMIT = 100 * 1024 * 1024;
export const canonical = value => JSON.stringify(value, (_, item) => {
  if (item && typeof item === "object" && !Array.isArray(item)) return Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]]));
  return item;
});
const sha256 = async text => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].map(byte => byte.toString(16).padStart(2, "0")).join("");
export const personalFingerprint = snapshot => sha256(canonical(encode(snapshot)));
const equal = (a, b) => canonical(encode(a)) === canonical(encode(b));
function encode(value) {
  if (value instanceof ArrayBuffer) {
    const bytes = new Uint8Array(value);
    let binary = "";
    for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return { $bytes: btoa(binary) };
  }
  if (Array.isArray(value)) return value.map(encode);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, encode(item)]));
  return value;
}
function decode(value, budget = { bytes: 0, nodes: 0 }, depth = 0) {
  if (depth > 64 || ++budget.nodes > 1000000) throw new Error("Backup structure exceeds supported limits.");
  if (!value || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(item => decode(item, budget, depth + 1));
  if (Object.hasOwn(value, "$bytes")) {
    if (Object.keys(value).length !== 1 || typeof value.$bytes !== "string" || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value.$bytes)) throw new Error("Invalid original-content encoding.");
    const binary = atob(value.$bytes);
    budget.bytes += binary.length;
    if (budget.bytes > LIMIT) throw new Error("Expanded backup exceeds the size limit.");
    return Uint8Array.from(binary, char => char.charCodeAt(0)).buffer;
  }
  if (Object.keys(value).some(key => ["__proto__", "prototype", "constructor"].includes(key))) throw new Error("Unsafe backup object keys.");
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, decode(item, budget, depth + 1)]));
}
const raw = (section, key) => section.local[key] === null ? null : JSON.parse(section.local[key]);
function assert(condition, message) { if (!condition) throw new Error(message); }
function validateDatabaseShape(section, expected) {
  assert(section && section.local && section.database && equal(Object.keys(section.database).sort(), Object.keys(expected).sort()), "Unsupported Tool storage inventory.");
  for (const [name, keyPath] of Object.entries(expected)) {
    const store = section.database[name];
    assert(store && Array.isArray(store.keys) && Array.isArray(store.values) && store.keys.length === store.values.length &&
      store.keys.length <= 100000 && new Set(store.keys).size === store.keys.length, "Invalid Tool store records.");
    if (keyPath) assert(store.values.every((record, i) => record?.[keyPath] === store.keys[i]), "Tool record identity mismatch.");
  }
}
async function validateSet(set) {
  const parsed = parsePuzzleSet(set);
  validatePuzzleSet(parsed);
  assert(await computePuzzleSetHash(parsed) === parsed.contentHash, "Puzzle Set content integrity failed.");
}
function validateStudy(value, reader) {
  if (!value) return;
  const snapshot = reader?.database.library.values[0];
  const source = snapshot?.sources.find(source => source.source.id === value.sourceId);
  assert(value.version === 1 && source?.games.some(game => game.record.id === value.gameId) &&
    typeof value.sourceName === "string" && Number.isSafeInteger(value.sourceSize) && value.sourceSize === source.source.size,
  "Reader normal study references missing or inconsistent content.");
  if (value.position) assert(Array.isArray(value.position.path) && value.position.path.every(n => Number.isSafeInteger(n) && n >= 0) &&
    typeof value.position.fen === "string" && typeof value.position.flipped === "boolean", "Invalid Reader study position.");
}
function validateSolution(value, sections) {
  if (!value) return;
  const context = decodeSolutionStudy(value);
  const run = sections.trainer?.database.runs.values.find(run => run.id === context.runId);
  const set = sections.trainer?.database["puzzle-sets"].values.find(record => record.id === context.setId)?.set;
  const puzzle = set?.puzzles[context.index];
  assert(run && run.setId === context.setId && puzzle?.id === context.puzzleId &&
    run.results[context.index]?.puzzleId === puzzle.id && solutionLineIdentity(puzzle) === context.line,
  "Solution Study requires its referenced Trainer Run and Puzzle Set. Select/include Trainer content too.");
}
export async function validateSections(sections) {
  for (const tool of SECTION_NAMES.filter(tool => Object.hasOwn(sections, tool))) {
    const section = sections[tool];
    assert(section?.local && section.database && equal(Object.keys(section.local).sort(), (KEYS[tool] || []).slice().sort()) &&
      Object.values(section.local).every(value => value === null || typeof value === "string"), `${tool}: invalid personal key inventory.`);
    try {
      if (tool === "reader") {
        validateDatabaseShape(section, { library: null });
        const { keys, values } = section.database.library;
        assert(keys.length <= 1 && (!keys.length || keys[0] === "active"), "Unknown Reader Library records; export refused.");
        const snapshot = values[0];
        if (snapshot) {
          parseSnapshot(snapshot);
          assert(snapshot.schemaVersion === 3, "Open PGN Reader once to upgrade its Library before Suite backup.");
          const ids = new Set();
          for (const source of snapshot.sources) {
            assert(source.source.game_count === source.games.length && source.source.size <= 50 * 1024 * 1024, "Reader source count or size is invalid.");
            for (const game of source.games) {
              assert(!ids.has(game.record.id) && game.scanned.offsetEnd <= source.sourceBytes.byteLength, "Reader game identity or byte range is invalid.");
              ids.add(game.record.id);
            }
            const bookmark = source.source.resumeBookmark;
            assert(!bookmark || (bookmark.sourceId === source.source.id && source.games.some(game => game.record.id === bookmark.gameId)), "Reader bookmark reference is missing.");
          }
        }
        validateStudy(raw(section, KEYS.reader[0]), section);
        validateSolution(section.local[KEYS.reader[1]], sections);
      } else if (tool === "generator") {
        validateDatabaseShape(section, { inbox: "id" });
        const activity = raw(section, KEYS.generator[0]);
        if (activity) {
          const parsed = parseActivity(activity);
          if (parsed.generatedSet) await validateSet(parsed.generatedSet);
        }
        assert(section.database.inbox.values.length <= 1, "Unknown Generator Handoff records.");
        for (const item of section.database.inbox.values) {
          assert(item.id === "pending", "Unknown Handoff identity.");
          await validateSet(item.set);
        }
      } else if (tool === "blind") {
        validateDatabaseShape(section, {});
        const attempts = raw(section, KEYS.blind[0]);
        if (attempts) {
          AttemptSchema.array().parse(attempts);
          assert(new Set(attempts.map(attempt => attempt.id)).size === attempts.length, "Duplicate Blind Chess Attempt identities.");
        }
        const activity = raw(section, KEYS.blind[1]);
        if (activity) parseActivitySnapshot(activity);
      } else if (tool === "trainer") {
        validateDatabaseShape(section, { "puzzle-sets": "id", runs: "id" });
        const sets = section.database["puzzle-sets"].values;
        for (const record of sets) {
          assert(record.id === record.set?.id && typeof record.archived === "boolean", "Invalid Trainer Puzzle Set wrapper.");
          await validateSet(record.set);
        }
        const active = new Set();
        for (const original of section.database.runs.values) {
          const run = parseRun(original);
          const set = sets.find(record => record.id === run.setId)?.set;
          assert(set && run.results.length === set.puzzles.length && run.results.every((result, i) => result.puzzleId === set.puzzles[i].id), "Trainer Run references missing or inconsistent Puzzle content.");
          if (run.status === "active") {
            assert(!active.has(run.setId) && run.currentPuzzleIndex < set.puzzles.length, "Conflicting active Trainer Runs.");
            assert(run.currentPuzzle.kind === "completed-after-error" ||
              run.currentPuzzle.moveIndex < set.puzzles[run.currentPuzzleIndex].moves.length, "Trainer Run has an invalid current Puzzle position.");
            active.add(run.setId);
          }
        }
      } else if (tool === "shared") {
        validateDatabaseShape(section, {});
        assert([null, "light", "dark"].includes(section.local[KEYS.shared[0]]), "Unsupported shared Theme.");
      }
    } catch (error) { throw new Error(`${tool}: ${error.message}`); }
  }
  assert(sections.recovery && Array.isArray(sections.recovery.alternatives) &&
    sections.recovery.imports && typeof sections.recovery.imports === "object", "Missing personal recovery inventory.");
  for (const alternative of sections.recovery.alternatives) {
    assert(typeof alternative.id === "string" && SECTION_NAMES.includes(alternative.tool) &&
      typeof alternative.label === "string" && typeof alternative.key === "string", "Invalid retained alternative.");
    const allowed = [...(KEYS[alternative.tool] || []).filter(key => key !== KEYS.blind[0]), ...(alternative.tool === "generator" ? ["handoff"] : [])];
    assert(allowed.includes(alternative.key), "Unsupported retained alternative key.");
    if (alternative.key === "handoff") await validateSet(alternative.value?.set);
    else {
      assert(typeof alternative.value === "string", "Retained local activity/preference must be serialized data.");
      if (alternative.key === KEYS.reader[0]) validateStudy(JSON.parse(alternative.value), sections.reader);
      if (alternative.key === KEYS.reader[1]) validateSolution(alternative.value, sections);
      if (alternative.key === KEYS.generator[0]) {
        const activity = parseActivity(JSON.parse(alternative.value));
        if (activity.generatedSet) await validateSet(activity.generatedSet);
      }
      if (alternative.key === KEYS.blind[1]) parseActivitySnapshot(JSON.parse(alternative.value));
      if (alternative.key === KEYS.shared[0]) assert(["light", "dark"].includes(alternative.value), "Invalid retained Theme.");
    }
  }
}
export async function makeArchive({ checkpointClients = false } = {}) {
  let channel;
  const checkpoint = new AbortController();
  if (checkpointClients) {
    assert(typeof BroadcastChannel === "function", "Coordinated checkpoints are unsupported. Save and close other Tool tabs before exporting.");
    channel = new BroadcastChannel("offline-chess:personal-checkpoint");
    channel.onmessage = event => {
      if (event.data?.type === "checkpoint-failed") checkpoint.abort(new Error(`${event.data.tool || "Tool"} checkpoint failed. No partial backup was offered. Save/close that Tool and retry.`));
    };
    channel.postMessage({ type: "checkpoint" });
  }
  try { return await withPersonalAccess(async () => {
    const sections = await readPersonalSections();
    await validateSections(sections);
    const encoded = encode(sections);
    const integrity = Object.fromEntries(await Promise.all(Object.entries(encoded).map(async ([tool, section]) => [tool, await sha256(canonical(section))])));
    const archive = { kind: "offline-chess-personal-backup", schemaVersion: 1, exportedAt: new Date().toISOString(),
      inventory: { reader: 3, generator: 1, blind: 1, trainer: 1, shared: 1 }, sections: encoded, integrity };
    const text = JSON.stringify(archive);
    assert(new Blob([text]).size <= LIMIT, "Personal backup exceeds the 100 MiB file limit. Use per-Tool exports.");
    return text;
  }, { waitForCheckpoint: checkpointClients, checkpointSignal: checkpoint.signal }); }
  finally { channel?.close(); }
}
export async function parseArchive(file) {
  assert(file.size <= LIMIT, "Backup exceeds the 100 MiB file limit.");
  const text = await file.text();
  let archive;
  try { archive = JSON.parse(text); } catch { throw new Error("Backup is not valid JSON."); }
  assert(archive?.kind === "offline-chess-personal-backup" && archive.schemaVersion === 1, "Unsupported or newer Suite backup format.");
  assert(archive.sections && Object.keys(archive.sections).every(tool => [...SECTION_NAMES, "recovery"].includes(tool)) &&
    Object.keys(archive.sections).filter(tool => SECTION_NAMES.includes(tool)).length, "Backup contains no supported personal sections.");
  const expected = { reader: 3, generator: 1, blind: 1, trainer: 1, shared: 1 };
  for (const [tool, section] of Object.entries(archive.sections)) {
    if (tool !== "recovery") assert(archive.inventory?.[tool] === expected[tool], `${tool}: unsupported Tool schema.`);
    assert(await sha256(canonical(section)) === archive.integrity?.[tool], `${tool}: backup integrity check failed.`);
  }
  const sections = decode(archive.sections);
  await validateSections(sections);
  return { sections, exportedAt: archive.exportedAt, identity: await sha256(canonical(archive.integrity)) };
}
export function downloadArchive(text) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = `offline-chess-personal-${new Date().toISOString().slice(0, 10)}.json`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

const comparableLocal = value => {
  try { return JSON.parse(value); } catch { return value; }
};
const sameLocal = (a, b) => equal(comparableLocal(a), comparableLocal(b));
async function importIdentity(namespace, value) {
  const hash = await sha256(`${namespace}:${canonical(encode(value))}`);
  // A deterministic UUID is valid in Tools which enforce UUID-shaped IDs.
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}
// A recovered copy can itself have been edited. Never overwrite it or make a
// later restore impossible: deterministically find/reuse the next exact copy.
async function retainedIdentity(namespace, source, records, remap) {
  for (let version = 0; version <= records.length; version++) {
    const id = await importIdentity(namespace, version ? { source, version } : source);
    const candidate = remap(id);
    const existing = records.find(record => record.id === id);
    if (!existing || equal(existing, candidate)) return id;
  }
  throw new Error("Could not allocate a retained identity. No personal data changed.");
}
async function retainAlternative(after, tool, key, value, label) {
  if (value === null) return;
  const id = await importIdentity(`${tool}:${key}`, typeof value === "string" ? comparableLocal(value) : value);
  if (!after.recovery.alternatives.some(item => item.id === id)) {
    after.recovery.alternatives.push({ id, tool, key, value: structuredClone(value), label });
  }
}
function normalizeSource(value) {
  const source = structuredClone(value);
  const bookmark = source.source.resumeBookmark;
  if (bookmark) source.source.resumeBookmark = { sourceId: 1, gameId: source.games.findIndex(game => game.record.id === bookmark.gameId) + 1 };
  source.source.id = 1;
  source.games.forEach((game, index) => { game.record.id = index + 1; });
  return source;
}
async function mergeReader(local, incoming, after, counts, maps) {
  const target = local.database.library.values[0] || { schemaVersion: 3, activeSourceId: null, sources: [] };
  const source = incoming.database.library.values[0];
  let sourceId = Math.max(0, ...target.sources.map(source => source.source.id)) + 1;
  let gameId = Math.max(0, ...target.sources.flatMap(source => source.games.map(game => game.record.id))) + 1;
  if (source) for (const item of source.sources) {
    const existing = target.sources.find(candidate => equal(normalizeSource(candidate), normalizeSource(item)));
    if (existing) {
      maps.sources[item.source.id] = existing.source.id;
      item.games.forEach((game, index) => { maps.games[game.record.id] = existing.games[index].record.id; });
      counts.duplicates++;
      continue;
    }
    const next = structuredClone(item);
    const conflict = target.sources.some(candidate => candidate.source.id === item.source.id);
    next.source.id = conflict ? sourceId++ : item.source.id;
    sourceId = Math.max(sourceId, next.source.id + 1);
    maps.sources[item.source.id] = next.source.id;
    next.games.forEach(game => {
      const original = game.record.id;
      game.record.id = gameId++;
      maps.games[original] = game.record.id;
    });
    if (next.source.resumeBookmark) next.source.resumeBookmark = {
      sourceId: next.source.id, gameId: maps.games[item.source.resumeBookmark.gameId],
    };
    target.sources.push(next);
    counts[conflict ? "conflicts" : "additions"]++;
  }
  if (target.activeSourceId === null && source?.activeSourceId) target.activeSourceId = maps.sources[source.activeSourceId];
  if (source || local.database.library.values.length) {
    local.database.library = { keys: ["active"], values: [target] };
  }
  const key = KEYS.reader[0];
  const study = raw(incoming, key);
  if (study) {
    study.sourceId = maps.sources[study.sourceId]; study.gameId = maps.games[study.gameId];
    incoming.local[key] = JSON.stringify(study);
  }
}
async function mergeTrainer(local, incoming, counts, maps) {
  const sets = local.database["puzzle-sets"].values, runs = local.database.runs.values;
  const setGraph = id => {
    const record = sets.find(record => record.id === id);
    return record && { ...record, id: "", set: { ...record.set, id: "" } };
  };
  for (const source of incoming.database["puzzle-sets"].values) {
    const record = structuredClone(source);
    const key = await importIdentity("trainer-set", record);
    const mapped = maps.imports[key];
    if (mapped) { record.id = mapped; record.set.id = mapped; }
    const existing = sets.find(candidate => candidate.id === record.id);
    if (existing && equal(existing, record)) { maps.sets[source.id] = existing.id; counts.duplicates++; continue; }
    if (existing) {
      const id = await retainedIdentity("trainer-set", source, sets, id => ({ ...record, id, set: { ...record.set, id } }));
      record.id = id; record.set.id = id;
      maps.imports[key] = id; counts.conflicts++;
    } else counts.additions++;
    maps.sets[source.id] = record.id;
    if (!sets.some(candidate => equal(candidate, record))) sets.push(record);
  }
  for (const source of incoming.database.runs.values) {
    const run = structuredClone(source);
    const key = await importIdentity("trainer-run", source);
    run.setId = maps.sets[source.setId];
    if (maps.imports[key]) {
      run.id = maps.imports[key].runId;
      run.setId = maps.imports[key].setId;
    }
    const existing = runs.find(candidate => candidate.id === run.id);
    if (existing && equal(existing, run) && equal(setGraph(run.setId), setGraph(maps.sets[source.setId]))) {
      maps.runs[source.id] = run.id; maps.runSets[source.id] = run.setId; counts.duplicates++; continue;
    }
    // A previous import may now point at an edited retained set. Build any new
    // alternative from the incoming graph, never that edited local graph.
    run.setId = maps.sets[source.setId];
    if (existing) {
      run.id = await retainedIdentity("trainer-run", source, runs, id => ({ ...run, id }));
      counts.conflicts++;
    } else counts.additions++;
    if (run.status === "active" && runs.some(candidate => candidate.status === "active" && candidate.setId === run.setId)) {
      const originalSet = sets.find(record => record.id === run.setId);
      assert(originalSet, "Incoming active Run has no Puzzle Set.");
      const copy = structuredClone(originalSet);
      copy.id = await retainedIdentity("trainer-active-set", { source, runId: run.id }, sets,
        id => ({ ...copy, id, set: { ...copy.set, id } }));
      copy.set.id = copy.id;
      const retained = sets.find(record => record.id === copy.id);
      if (!retained) sets.push(copy);
      run.setId = copy.id;
      counts.conflicts++;
    }
    if (!runs.some(candidate => equal(candidate, run))) runs.push(run);
    maps.imports[key] = { runId: run.id, setId: run.setId };
    maps.runs[source.id] = run.id; maps.runSets[source.id] = run.setId;
  }
  local.database["puzzle-sets"].keys = sets.map(record => record.id);
  local.database.runs.keys = runs.map(run => run.id);
}
async function mergeBlind(local, incoming, counts, maps) {
  const attempts = raw(local, KEYS.blind[0]) || [];
  const additions = raw(incoming, KEYS.blind[0]) || [];
  let changed = false;
  for (const source of additions) {
    const item = structuredClone(source);
    const key = await importIdentity("blind-attempt", source);
    if (maps.imports[key]) item.id = maps.imports[key];
    const existing = attempts.find(attempt => attempt.id === item.id);
    if (existing && equal(existing, item)) { counts.duplicates++; maps.attempts[source.id] = item.id; continue; }
    if (existing) {
      item.id = await retainedIdentity("blind-attempt", source, attempts, id => ({ ...item, id }));
      counts.conflicts++; maps.imports[key] = item.id;
    }
    else counts.additions++;
    if (!attempts.some(attempt => equal(attempt, item))) { attempts.push(item); changed = true; }
    maps.attempts[source.id] = item.id;
  }
  if (changed) local.local[KEYS.blind[0]] = JSON.stringify(attempts);
  const activity = raw(incoming, KEYS.blind[1]);
  if (activity) {
    if (activity.activity.activityId && maps.attempts[activity.activity.activityId]) activity.activity.activityId = maps.attempts[activity.activity.activityId];
    if (activity.activity.kind === "finished" && maps.attempts[activity.activity.attempt.id]) activity.activity.attempt.id = maps.attempts[activity.activity.attempt.id];
    incoming.local[KEYS.blind[1]] = JSON.stringify(activity);
  }
}
function sectionInventory(tool, section) {
  if (tool === "reader") {
    const sources = section.database.library.values[0]?.sources || [];
    return `${sources.length} PGN sources, ${sources.reduce((n, source) => n + source.games.length, 0)} games, ${Object.values(section.local).filter(value => value !== null && value !== "null").length} study contexts`;
  }
  if (tool === "trainer") return `${section.database["puzzle-sets"].values.length} Puzzle Sets, ${section.database.runs.values.length} Runs, ${section.database.runs.values.reduce((n, run) => n + run.results.length, 0)} Puzzle Results`;
  if (tool === "blind") return `${(raw(section, KEYS.blind[0]) || []).length} Attempts, ${section.local[KEYS.blind[1]] === null ? 0 : 1} Saved Activities`;
  if (tool === "generator") return `${section.local[KEYS.generator[0]] === null ? 0 : 1} Saved Activities (including inputs and generated output), ${section.database.inbox.values.length} pending Handoffs`;
  return `${section.local[KEYS.shared[0]] === null ? 0 : 1} Theme preferences`;
}
export async function previewRestore(archive, selected, mode = "merge") {
  assert(["merge", "replace"].includes(mode) && selected.length > 0 && new Set(selected).size === selected.length &&
    selected.every(tool => SECTION_NAMES.includes(tool) && Object.hasOwn(archive.sections, tool)), "Select only present supported personal sections.");
  return withPersonalAccess(async () => {
    const before = await readPersonalSections();
    await validateSections(before);
    const after = structuredClone(before);
    const incoming = structuredClone(archive.sections);
    const counts = Object.fromEntries(selected.map(tool => [tool, { additions: 0, duplicates: 0, conflicts: 0 }]));
    const maps = Object.fromEntries(["sources", "games", "sets", "runs", "runSets", "attempts"].map(key => [key, Object.create(null)]));
    maps.imports = after.recovery.imports;
    if (mode === "replace") {
      for (const tool of selected) after[tool] = structuredClone(incoming[tool]);
      after.recovery.alternatives = after.recovery.alternatives.filter(item => !selected.includes(item.tool));
      after.recovery.imports = {};
      // Context is retained but never replayed as a transport event or an
      // automatically opened solution. Explicit recovery is a separate action.
      if (selected.includes("reader")) after.reader.local[KEYS.reader[1]] = null;
      if (selected.includes("generator")) after.generator.database.inbox = { keys: [], values: [] };
    } else {
      if (selected.includes("reader")) await mergeReader(after.reader, incoming.reader, after, counts.reader, maps);
      if (selected.includes("trainer")) await mergeTrainer(after.trainer, incoming.trainer, counts.trainer, maps);
      if (selected.includes("blind")) await mergeBlind(after.blind, incoming.blind, counts.blind, maps);
      for (const tool of selected) {
        for (const key of KEYS[tool] || []) {
          if (tool === "blind" && key === KEYS.blind[0]) continue;
          if (key === KEYS.reader[1]) continue;
          const value = incoming[tool].local[key];
          if (value === null) continue;
          const current = after[tool].local[key];
          if (sameLocal(current, value)) counts[tool].duplicates++;
          else if (current === null || current === "null") { after[tool].local[key] = value; counts[tool].additions++; }
          else {
            await retainAlternative(after, tool, key, value, `${tool} saved activity / preference from ${archive.exportedAt}`);
            counts[tool].conflicts++;
          }
        }
      }
    }
    if (selected.includes("generator")) {
      for (const record of incoming.generator.database.inbox.values) {
        if (mode !== "merge" || !before.generator.database.inbox.values.some(current => equal(current, record))) {
          await retainAlternative(after, "generator", "handoff", record, `Pending Handoff from ${archive.exportedAt} (not automatically consumed)`);
        }
      }
    }
    if (selected.includes("reader") && incoming.reader.local[KEYS.reader[1]]) {
      const context = raw(incoming.reader, KEYS.reader[1]);
      if (mode === "merge" && selected.includes("trainer")) {
        context.setId = maps.runSets[context.runId] || maps.sets[context.setId];
        context.runId = maps.runs[context.runId];
      }
      if (mode !== "merge" || !sameLocal(before.reader.local[KEYS.reader[1]], JSON.stringify(context))) {
        await retainAlternative(after, "reader", KEYS.reader[1], JSON.stringify(context), `Puzzle Solution Study context from ${archive.exportedAt} (not opened automatically)`);
      }
    }
    for (const alternative of incoming.recovery.alternatives) {
      if (!selected.includes(alternative.tool)) continue;
      let value = alternative.value;
      if (mode === "merge" && alternative.key === KEYS.reader[0]) {
        const study = JSON.parse(value);
        if (study) { study.sourceId = maps.sources[study.sourceId]; study.gameId = maps.games[study.gameId]; }
        value = JSON.stringify(study);
      }
      if (mode === "merge" && alternative.key === KEYS.reader[1] && selected.includes("trainer")) {
        const context = decodeSolutionStudy(value);
        context.setId = maps.runSets[context.runId] || maps.sets[context.setId];
        context.runId = maps.runs[context.runId];
        value = JSON.stringify(context);
      }
      if (mode === "merge" && alternative.key === KEYS.blind[1]) {
        const activity = JSON.parse(value);
        if (maps.attempts[activity.activity.activityId]) activity.activity.activityId = maps.attempts[activity.activity.activityId];
        if (activity.activity.kind === "finished" && maps.attempts[activity.activity.attempt.id]) {
          activity.activity.attempt.id = maps.attempts[activity.activity.attempt.id];
        }
        value = JSON.stringify(activity);
      }
      await retainAlternative(after, alternative.tool, alternative.key, value, alternative.label);
    }
    await validateSections(after);
    const inventory = Object.fromEntries(selected.map(tool => [tool, {
      removing: sectionInventory(tool, before[tool]), incoming: sectionInventory(tool, incoming[tool]),
    }]));
    return { before, after, selected, mode, counts, inventory, exportedAt: archive.exportedAt };
  });
}
export async function applyRestore(preview, confirmedReplacement = false) {
  assert(preview.mode !== "replace" || confirmedReplacement === true, "Replacement requires a separate destructive confirmation.");
  return withPersonalAccess(async () => {
    const current = await readPersonalSections();
    assert(equal(current, preview.before), "Personal data changed after preview. Rebuild the preview before restoring.");
    await validateSections(preview.after);
    await commitPersonalSections(current, preview.after, preview.selected);
    return preview.counts;
  });
}
export async function listAlternatives() {
  return withPersonalAccess(async () => (await readPersonalSections()).recovery.alternatives);
}
export async function activateAlternative(id) {
  return withPersonalAccess(async () => {
    const before = await readPersonalSections();
    const after = structuredClone(before);
    const item = after.recovery.alternatives.find(candidate => candidate.id === id);
    assert(item, "This retained alternative is no longer available. Reopen the alternatives list.");
    let selected = [item.tool], href;
    if (item.key === "handoff") {
      // Deliberately import content, not a transport event. Visiting Trainer
      // must still require its normal Start/Resume action.
      const maps = { sets: Object.create(null), runs: Object.create(null), runSets: Object.create(null), imports: after.recovery.imports };
      await mergeTrainer(after.trainer, { database: {
        "puzzle-sets": { values: [{ id: item.value.set.id, set: item.value.set, archived: false }] },
        runs: { values: [] },
      } }, { additions: 0, duplicates: 0, conflicts: 0 }, maps);
      selected = ["trainer"]; href = "/woodpecker-trainer/?recovered=1";
    } else {
      assert((KEYS[item.tool] || []).includes(item.key), "Unsupported retained alternative.");
      if (item.key === KEYS.reader[1]) {
        validateSolution(item.value, after);
        const context = decodeSolutionStudy(item.value);
        const run = after.trainer.database.runs.values.find(run => run.id === context.runId);
        assert(canStudySolution(run, context.index), "Solve the Puzzle or explicitly reveal its solution in Trainer before studying it. No activity changed.");
        href = "/pgn-reader/?solution=1";
      }
      await retainAlternative(after, item.tool, item.key, before[item.tool].local[item.key], `${item.tool} activity / preference before alternative activation`);
      after[item.tool].local[item.key] = item.value;
    }
    await validateSections(after);
    await commitPersonalSections(before, after, selected);
    return { href };
  });
}
