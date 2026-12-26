import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { installWorkerUpdateFixture, replaceFixtureWorker } from "./worker-update-fixture";

test.beforeEach(async ({ page }) => installWorkerUpdateFixture(page));

const manifest = JSON.parse(readFileSync(new URL("../../apps/woodpecker/apps/generator/public/puzzle-index-manifest.json", import.meta.url), "utf8"));
const index = gzipSync(readFileSync(new URL("../../apps/woodpecker/apps/generator/public/puzzle-index.jsonl", import.meta.url)));
const indexPath = "/woodpecker-generator/puzzle-index.generated.jsonl.gz";
const manifestPath = "/woodpecker-generator/puzzle-index.generated-manifest.json";
const digest = createHash("sha256").update(index).digest("hex");
const descriptor = { kind: "suite-collection-release", schemaVersion: 1, collectionId: "lichess",
  manifest, bytes: index.length, digest, release: digest, format: 1,
  url: `${indexPath}?release=${digest}`, chunks: [{ bytes: index.length, digest }] };

test("Generator entry, Saved Activity, switcher, Generate and HEAD never bypass collection consent", async ({ page, context }) => {
  const fixture = `
    const networkFetch = self.fetch.bind(self);
    let fullGets = 0;
    self.fetch = async (input, options) => {
      const request = new Request(new URL(typeof input === 'string' ? input : input.url, self.location.origin), options ?? (typeof input === 'string' ? undefined : input));
      if (new URL(request.url).pathname === ${JSON.stringify(manifestPath)}) return new Response(${JSON.stringify(JSON.stringify(manifest))});
      if (new URL(request.url).pathname === ${JSON.stringify(indexPath)}) {
        if (request.method === 'GET') fullGets++;
        return new Response(request.method === 'HEAD' ? null : new Uint8Array(${JSON.stringify([...index])}), { headers: { 'Content-Length': '${index.length}' } });
      }
      return networkFetch(input, options);
    };
    self.addEventListener('message', event => { if (event.data === 'fixture:full-gets') event.ports[0].postMessage(fullGets); });
  `;
  await context.route("**/sw.js", route => route.fulfill({ contentType: "application/javascript", body: fixture + readFileSync(new URL("../../dist/sw.js", import.meta.url), "utf8")
    .replace(/const BUILT_COLLECTION = .*;/, `const BUILT_COLLECTION = ${JSON.stringify(descriptor)};`) }));
  const fullGets = () => page.evaluate(() => new Promise<number>(resolve => {
    const channel = new MessageChannel();
    channel.port1.onmessage = event => resolve(event.data);
    navigator.serviceWorker.controller!.postMessage('fixture:full-gets', [channel.port2]);
  }));
  await page.goto("/");
  await expect(page.locator("[data-tools]")).toHaveText("Tools: usable offline.");
  await page.getByRole("button", { name: "Offline status: Not ready", exact: true }).click();
  await page.goto("/woodpecker-generator/");
  await expect(page.getByRole("button", { name: "Generate puzzle set" })).toBeEnabled();
  expect(await fullGets()).toBe(0);
  await page.getByLabel("Puzzles", { exact: true }).fill("1");
  await page.reload();
  await expect(page.getByRole("button", { name: "Resume", exact: true })).toBeVisible();
  await expect(page.getByText(`${manifest.recordCount} local records`, { exact: true })).toBeVisible();
  expect(await fullGets()).toBe(0);
  await page.getByRole("button", { name: "Switch Tool" }).click();
  expect(await fullGets()).toBe(0);
  await page.getByRole("button", { name: "Switch Tool" }).click();
  await page.getByRole("button", { name: "Resume", exact: true }).click();
  expect(await fullGets()).toBe(0);
  await page.getByRole("button", { name: "Generate puzzle set" }).click();
  await expect(page.getByRole("button", { name: "Export JSON" })).toBeVisible();
  expect(await fullGets()).toBe(0);
  const warmedGets = await fullGets();
  expect(await page.evaluate(async path => {
    const response = await fetch(path, { method: "HEAD" });
    return { length: response.headers.get("Content-Length"), body: await response.text() };
  }, indexPath)).toEqual({ length: null, body: "" });
  expect(await fullGets()).toBe(warmedGets);
});

test("optional full database is verified offline independently without index requests", async ({ page, context }) => {
  const requests: string[] = [];
  context.on("request", request => { if (request.url().includes("puzzle-index.generated")) requests.push(request.url()); });
  await context.route("**/sw.js", route => route.fulfill({
    contentType: "application/javascript",
    body: readFileSync(new URL("../../dist/sw.js", import.meta.url), "utf8")
      .replace(/const BUILT_COLLECTION = .*;/, `const BUILT_COLLECTION = ${JSON.stringify(descriptor)};`),
  }));
  await page.goto("/");
  await expect(page.locator("[data-tools]")).toHaveText("Tools: usable offline.");
  await page.getByRole("button", { name: "Offline status: Not ready", exact: true }).click();
  const database = page.locator("[data-offline-database]");
  await expect(database).toContainText("Full puzzle database: unavailable");
  await page.evaluate(async ({ manifestPath, indexPath, manifest, bytes }) => {
    const cache = await caches.open((await caches.keys()).find(name => name.startsWith("offline-chess-suite-v1-"))!);
    await cache.put(manifestPath, new Response(JSON.stringify(manifest)));
    await cache.put(indexPath, new Response(new Uint8Array(bytes), { headers: { "Content-Length": String(bytes.length) } }));
  }, { manifestPath, indexPath, manifest, bytes: [...index] });
  await page.getByText("Advanced", { exact: true }).click();
  await page.getByRole("button", { name: "Check for collection updates", exact: true }).click();
  await expect(database).toContainText("Full puzzle database: available offline");
  await context.setOffline(true);
  await page.getByRole("button", { name: "Recheck resources", exact: true }).click();
  await expect(database).toContainText("Full puzzle database: available offline");
  await expect(page.getByRole("button", { name: "Offline status: Ready", exact: true })).toBeVisible();
  await page.evaluate(async () => {
    const cache = await caches.open((await caches.keys()).find(name => name.startsWith("offline-chess-suite-v1-"))!);
    await cache.delete("/woodpecker-generator/puzzle-index.jsonl");
  });
  await page.getByRole("button", { name: "Recheck resources", exact: true }).click();
  await expect(page.getByRole("button", { name: "Offline status: Not ready", exact: true })).toBeVisible();
  await expect(database).toContainText("Full puzzle database: available offline");
  await page.evaluate(async path => {
    const db = await new Promise<IDBDatabase>(resolve => {
      const request = indexedDB.open("offline-chess-collections-v1", 1);
      request.onsuccess = () => resolve(request.result);
    });
    await new Promise<void>(resolve => {
      const tx = db.transaction("chunks", "readwrite"); tx.objectStore("chunks").clear(); tx.oncomplete = () => resolve();
    });
    db.close();
  }, indexPath);
  await page.getByRole("button", { name: "Recheck resources", exact: true }).click();
  await expect(database).toContainText("Full puzzle database: incomplete");
  await expect(database).toContainText("Previously available offline data is no longer verified");
  expect(requests).toEqual([]);
});

test("stale, failed, malformed and removed full resources never imply availability", async ({ page, context }) => {
  await context.route("**/sw.js", route => route.fulfill({
    contentType: "application/javascript",
    body: readFileSync(new URL("../../dist/sw.js", import.meta.url), "utf8")
      .replace(/const BUILT_COLLECTION = .*;/, `const BUILT_COLLECTION = ${JSON.stringify(descriptor)};`),
  }));
  await page.goto("/");
  await expect(page.locator("[data-tools]")).toHaveText("Tools: usable offline.");
  await page.getByRole("button", { name: "Offline status: Not ready", exact: true }).click();
  const database = page.locator("[data-offline-database]");
  await page.getByText("Advanced", { exact: true }).click();
  for (const scenario of ["stale", "failed", "short", "malformed", "old-cache", "missing-manifest", "complete", "removed"]) {
    await page.evaluate(async ({ scenario, manifest, manifestPath, indexPath, bytes }) => {
      const name = (await caches.keys()).find(name => name.startsWith("offline-chess-suite-v1-"))!;
      const cache = await caches.open(name);
      await cache.delete(manifestPath);
      await cache.delete(indexPath);
      if (scenario === "removed") {
        const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open("offline-chess-collections-v1", 1); request.onsuccess = () => resolve(request.result); });
        await new Promise<void>(resolve => { const tx = db.transaction("chunks", "readwrite"); tx.objectStore("chunks").clear(); tx.oncomplete = () => resolve(); });
        db.close(); return;
      }
      const target = scenario === "old-cache" ? await caches.open("offline-chess-suite-v1-stale") : cache;
      if (scenario !== "missing-manifest") await target.put(manifestPath, new Response(scenario === "malformed" ? "{" : JSON.stringify(scenario === "stale" ? { ...manifest, source: { ...manifest.source, snapshot: "2000-01-01" } } : manifest)));
      await target.put(indexPath, new Response(new Uint8Array(scenario === "short" ? bytes.slice(0, 3) : bytes), { status: scenario === "failed" ? 503 : 200 }));
    }, { scenario, manifest, manifestPath, indexPath, bytes: [...index] });
    if (scenario !== "removed") await page.getByRole("button", { name: "Check for collection updates", exact: true }).click();
    await page.getByRole("button", { name: "Recheck resources", exact: true }).click();
    const expected = scenario === "complete" ? "available offline" : scenario === "removed" ? "incomplete" : "unavailable";
    await expect(database).toContainText(`Full puzzle database: ${expected}`);
    const label = scenario === "complete" ? "Ready" : ["short", "malformed", "old-cache", "missing-manifest"].includes(scenario) ? "Error" : "Not ready";
    await expect(page.getByRole("button", { name: `Offline status: ${label}`, exact: true })).toBeVisible();
  }
  await expect(database).toContainText("Previously available offline data is no longer verified");
});

test("an explicitly verified collection survives a safely activated Suite update", async ({ page, context }) => {
  let source = `const originalFetch = self.fetch.bind(self);
    self.fetch = (input, options) => new URL(typeof input === "string" ? input : input.url, self.location.origin).pathname === "${indexPath}"
      ? Promise.resolve(new Response(new Uint8Array(${JSON.stringify([...index])}))) : originalFetch(input, options);
    ` + readFileSync(new URL("../../dist/sw.js", import.meta.url), "utf8")
    .replace(/const BUILT_COLLECTION = .*;/, `const BUILT_COLLECTION = ${JSON.stringify(descriptor)};`);
  await context.route("**/sw.js*", route => route.fulfill({ contentType: "application/javascript", body: source }));
  await page.goto("/");
  await expect(page.locator("[data-tools]")).toHaveText("Tools: usable offline.");
  await page.getByRole("button", { name: "Offline status: Not ready", exact: true }).click();
  const database = page.locator("[data-offline-database]");
  await expect(database).toContainText("Full puzzle database: unavailable");
  expect(await page.evaluate(async path => (await fetch(path, { method: "HEAD" })).status, indexPath)).toBe(404);
  await page.getByRole("button", { name: /^Download full collection/ }).click();
  await expect(database).toContainText("Full puzzle database: available offline", { timeout: 5000 });
  source = source.replace(/const CACHE = "[^"]+";/, 'const CACHE = "offline-chess-suite-v1-full-update-fixture";');
  await replaceFixtureWorker(page, "full-update");
  await page.getByText("Advanced", { exact: true }).click();
  await page.getByRole("button", { name: "Save work and reload into update", exact: true }).click();
  await expect(page.getByRole("button", { name: "Offline status: Ready", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Offline status: Ready", exact: true }).click();
  await expect(database).toContainText("Full puzzle database: available offline");
});
