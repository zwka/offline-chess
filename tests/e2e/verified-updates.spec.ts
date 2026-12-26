import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { installWorkerUpdateFixture, replaceFixtureWorker } from "./worker-update-fixture";

test.beforeEach(async ({ page }) => installWorkerUpdateFixture(page));
test.setTimeout(60_000);

const source = () => readFileSync(new URL("../../dist/sw.js", import.meta.url), "utf8");
const ready = (page: any) => expect(page.locator("[data-tools]")).toHaveText("Tools: usable offline.", { timeout: 30000 });
async function reloadThrough(page: any, name: string) {
  if (!await page.locator("[data-advanced]").evaluate((el: HTMLDetailsElement) => el.open)) await page.getByText("Advanced", { exact: true }).click();
  await Promise.all([page.waitForEvent("load"), page.getByRole("button", { name, exact: true }).click()]);
  await ready(page);
}

test("a failed required-resource update retains the complete offline Suite", async ({ page, context }) => {
  let worker = source();
  await context.route("**/sw.js*", route => route.fulfill({ contentType: "application/javascript", body: worker }));
  await page.goto("/");
  await ready(page);
  worker = `const originalFetch = self.fetch.bind(self);
    self.fetch = (input, options) => new URL(typeof input === "string" ? input : input.url, self.location.origin).pathname === "/woodpecker-generator/puzzle-index.jsonl"
      ? Promise.resolve(new Response("failed", {status: 503})) : originalFetch(input, options);
    ` + source().replace(/const CACHE = "[^"]+";/, 'const CACHE = "offline-chess-suite-v1-failed-update";');
  await replaceFixtureWorker(page, "failed-update");
  await page.evaluate(async () => {
    const registration = (await navigator.serviceWorker.getRegistration())!;
    const worker = registration.installing;
    if (worker) await new Promise<void>(resolve => worker.addEventListener("statechange", () => {
      if (["redundant", "installed", "activated"].includes(worker.state)) resolve();
    }));
  });
  await ready(page);
  await expect.poll(() => page.evaluate(() => caches.keys())).not.toContain("offline-chess-suite-v1-failed-update");
  await context.setOffline(true);
  for (const path of ["/blind-chess/", "/pgn-reader/", "/woodpecker-generator/", "/woodpecker-trainer/"]) {
    await page.goto(path);
    await ready(page);
  }
});

test("HTTP success with mixed resource bytes cannot install a replacement", async ({ page, context }) => {
  let worker = source();
  await context.route("**/sw.js*", route => route.fulfill({ contentType: "application/javascript", body: worker }));
  await page.goto("/");
  await ready(page);
  worker = `const originalFetch = self.fetch.bind(self);
    self.fetch = (input, options) => new URL(typeof input === "string" ? input : input.url, self.location.origin).pathname === "/woodpecker-generator/puzzle-index.jsonl"
      ? Promise.resolve(new Response("wrong deployment", {status: 200})) : originalFetch(input, options);
    ` + source().replace(/const CACHE = "[^"]+";/, 'const CACHE = "offline-chess-suite-v1-mixed-update";');
  await replaceFixtureWorker(page, "mixed-update");
  await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.installing?.state ?? "settled"), { timeout: 30000 }).toBe("settled");
  await ready(page);
  await context.setOffline(true);
  await page.goto("/woodpecker-generator/");
  await ready(page);
});

test("update activation waits for other tabs, and a compatible previous Suite can be reloaded", async ({ page, context }) => {
  let worker = source();
  await context.route("**/sw.js*", route => route.fulfill({ contentType: "application/javascript", body: worker }));
  await page.goto("/");
  await ready(page);
  const previous = await page.evaluate(async () => (await caches.keys()).find(name => /^offline-chess-suite-v1-[a-f0-9]{12}$/.test(name)));
  const other = await context.newPage();
  await other.goto("/woodpecker-generator/");
  await ready(other);
  worker = source().replace(/const CACHE = "[^"]+";/, 'const CACHE = "offline-chess-suite-v1-approved-update";');
  await replaceFixtureWorker(page, "approved-update");
  // A late Tool registration must not silently supersede the fixture candidate
  // with Chromium's same-URL /sw.js update check.
  await other.evaluate(() => navigator.serviceWorker.register("/sw.js", { scope: "/" }));
  await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.waiting?.scriptURL),
    { timeout: 30000 }).toContain("?fixture=approved-update");
  await page.getByRole("button", { name: /Offline status/ }).click();
  await page.getByText("Advanced", { exact: true }).click();
  await page.getByRole("button", { name: "Save work and reload into update", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Another Suite tab blocks");
  await other.close();
  await reloadThrough(page, "Save work and reload into update");
  await expect.poll(() => page.evaluate(async () => {
    const response = await (await caches.open("offline-chess-suite-control-v1")).match("/state");
    return response && response.json();
  }), { timeout: 30000 }).toMatchObject({ active: "offline-chess-suite-v1-approved-update", previous });
  await page.getByRole("button", { name: /Offline status/ }).click();
  await reloadThrough(page, "Reload previous compatible Suite");
  await expect.poll(() => page.evaluate(async () => {
    const response = await (await caches.open("offline-chess-suite-control-v1")).match("/state");
    return (await response!.json()).active;
  })).toBe(previous);
});

test("targeted repair checks the bytes and incompatible rollback is refused", async ({ page, context }) => {
  let worker = source();
  await context.route("**/sw.js*", route => route.fulfill({ contentType: "application/javascript", body: worker }));
  await page.goto("/");
  await ready(page);
  await page.evaluate(async () => {
    const name = (await caches.keys()).find(name => /^offline-chess-suite-v1-[a-f0-9]{12}$/.test(name))!;
    await (await caches.open(name)).put("/woodpecker-generator/puzzle-index.jsonl", new Response("equal HTTP status, wrong bytes"));
  });
  await page.getByRole("button", { name: /Offline status/ }).click();
  await expect(page.getByRole("dialog")).toContainText("Required Tool resources are missing");
  await page.getByRole("button", { name: "Repair required resources", exact: true }).click();
  await ready(page);
  await page.getByRole("button", { name: "Close", exact: true }).click();
  worker = source().replace(/const CACHE = "[^"]+";/, 'const CACHE = "offline-chess-suite-v1-schema-update";');
  await replaceFixtureWorker(page, "schema-update");
  await page.getByRole("button", { name: /Offline status/ }).click();
  await reloadThrough(page, "Save work and reload into update");
  await page.evaluate(async () => {
    const name = (await caches.keys()).find(name => /^offline-chess-suite-v1-[a-f0-9]{12}$/.test(name))!;
    const cache = await caches.open(name);
    const marker = await cache.match("/.suite-complete");
    await cache.put("/.suite-complete", new Response(JSON.stringify({ ...await marker!.json(), schema: 999 })));
  });
  await page.getByRole("button", { name: /Offline status/ }).click();
  await page.getByText("Advanced", { exact: true }).click();
  await page.getByRole("button", { name: "Reload previous compatible Suite", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Safe rollback is unavailable");
  await ready(page);
});

test("a failed post-activation check can roll back without mixing builds or changing personal work", async ({ page, context }) => {
  let worker = source();
  await context.route("**/sw.js*", route => route.fulfill({ contentType: "application/javascript", body: worker }));
  await page.goto("/"); await ready(page);
  await page.evaluate(() => localStorage.setItem("offline-chess.theme.v1", "light"));
  const previous = await page.evaluate(async () => (await caches.keys()).find(name => /^offline-chess-suite-v1-[a-f0-9]{12}$/.test(name)));
  worker = source().replace(/const CACHE = "[^"]+";/, 'const CACHE = "offline-chess-suite-v1-abcdefabcdef";');
  await replaceFixtureWorker(page, "post-activation");
  await page.getByRole("button", { name: /Offline status/ }).click();
  await page.getByText("Advanced", { exact: true }).click();
  // An outgoing Tool may veto transition when its checkpoint cannot be saved.
  await page.evaluate(() => window.addEventListener("offline-chess:before-navigate", event => event.preventDefault(), { once: true }));
  await page.getByRole("button", { name: "Save work and reload into update", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("could not be checkpointed");
  await reloadThrough(page, "Save work and reload into update");
  await page.evaluate(async () => {
    await (await caches.open("offline-chess-suite-v1-abcdefabcdef")).delete("/woodpecker-generator/puzzle-index.jsonl");
  });
  await page.getByRole("button", { name: /Offline status/ }).click();
  await expect(page.getByRole("dialog")).toContainText("Required Tool resources are missing");
  await reloadThrough(page, "Reload previous compatible Suite");
  await expect.poll(() => page.evaluate(async () => {
    const response = await (await caches.open("offline-chess-suite-control-v1")).match("/state");
    return (await response!.json()).active;
  })).toBe(previous);
  expect(await page.evaluate(() => localStorage.getItem("offline-chess.theme.v1"))).toBe("light");
  await context.setOffline(true);
  for (const path of ["/blind-chess/", "/pgn-reader/", "/woodpecker-generator/", "/woodpecker-trainer/"]) {
    await page.goto(path); await ready(page);
  }
});

test("bounded retirement removes only recorded unreferenced builds and preserves legacy adoption sources", async ({ page, context }) => {
  let worker = source();
  await context.route("**/sw.js*", route => route.fulfill({ contentType: "application/javascript", body: worker }));
  await page.goto("/"); await ready(page);
  await page.evaluate(async () => {
    const current = (await caches.keys()).find(name => /^offline-chess-suite-v1-[a-f0-9]{12}$/.test(name))!;
    const marker = (await (await caches.open(current)).match("/.suite-complete"))!;
    await (await caches.open("offline-chess-suite-v1-111111111111")).put("/.suite-complete", marker.clone());
    const legacy = await caches.open("offline-chess-suite-v1-222222222222");
    await legacy.put("/.suite-complete", marker.clone());
    await legacy.put("/woodpecker-generator/puzzle-index.generated.jsonl.gz", new Response("preserve recognized adoption source"));
    await (await caches.open("other-owned-cache")).put("/user", new Response("unrelated"));
    const state = await caches.open("offline-chess-suite-control-v1");
    await state.put("/state", new Response(JSON.stringify({ active: current, previous: null, schema: 1,
      retired: ["offline-chess-suite-v1-111111111111", "offline-chess-suite-v1-222222222222", "other-owned-cache"] })));
  });
  await page.getByRole("button", { name: /Offline status/ }).click();
  await page.getByRole("button", { name: "Recheck resources", exact: true }).click();
  await expect.poll(() => page.evaluate(() => caches.keys())).not.toContain("offline-chess-suite-v1-111111111111");
  const names = await page.evaluate(() => caches.keys());
  expect(names).toContain("offline-chess-suite-v1-222222222222");
  expect(names).toContain("other-owned-cache");
});
