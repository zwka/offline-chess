import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const manifest = JSON.parse(readFileSync(new URL("../../apps/woodpecker/apps/generator/public/puzzle-index-manifest.json", import.meta.url), "utf8"));
const payload = gzipSync(readFileSync(new URL("../../apps/woodpecker/apps/generator/public/puzzle-index.jsonl", import.meta.url)));
const digest = createHash("sha256").update(payload).digest("hex");
const release = {
  kind: "suite-collection-release", schemaVersion: 1, collectionId: "lichess",
  release: digest, format: 1, bytes: payload.length, digest,
  url: `/woodpecker-generator/puzzle-index.generated.jsonl.gz?release=${digest}`, manifest,
  chunks: [{ bytes: payload.length, digest }],
};

async function fixture(context: BrowserContext, corrupt = false, extra = "", chunkSize = 1024 * 1024) {
  const bytes = [...payload];
  if (corrupt) bytes[10] ^= 1;
  const chunks = [];
  for (let offset = 0; offset < payload.length; offset += chunkSize) {
    const part = payload.subarray(offset, offset + chunkSize);
    chunks.push({ bytes: part.length, digest: createHash("sha256").update(part).digest("hex") });
  }
  const descriptor = { ...release, chunks };
  const prefix = `
    const fixturePayload = new Uint8Array(${JSON.stringify(bytes)});
    let fixtureLatest = ${JSON.stringify(descriptor)};
    const fixturePayloads = new Map([[fixtureLatest.release, fixturePayload]]);
    const fixtureFetch = self.fetch.bind(self);
    let fullGets = 0;
    self.fetch = async (input, options) => {
      const url = new URL(typeof input === "string" ? input : input.url, self.location.origin);
      if (url.pathname === "/collection-release.json") return new Response(JSON.stringify(fixtureLatest));
      if (url.pathname.endsWith("/puzzle-index.generated.jsonl.gz")) {
        fullGets++;
        return new Response(fixturePayloads.get(url.searchParams.get("release")) || fixturePayload, {headers: {"ETag": '"fixture-v1"'}});
      }
      return fixtureFetch(input, options);
    };
    self.addEventListener("message", event => {
      if (event.data === "fixture:full-gets") event.ports[0].postMessage(fullGets);
      if (event.data?.type === "fixture:latest") {
        fixtureLatest = event.data.descriptor;
        fixturePayloads.set(fixtureLatest.release, new Uint8Array(event.data.bytes));
        event.ports[0].postMessage(true);
      }
    });`;
  await context.route("**/sw.js*", route => route.fulfill({
    contentType: "application/javascript",
    body: prefix + extra + readFileSync(new URL("../../dist/sw.js", import.meta.url), "utf8")
      .replace(/const BUILT_COLLECTION = .*;/, `const BUILT_COLLECTION = ${JSON.stringify(descriptor)};`),
  }));
}
const gets = (page: Page) => page.evaluate(() => new Promise<number>(resolve => {
  const channel = new MessageChannel();
  channel.port1.onmessage = event => { channel.port1.close(); resolve(event.data); };
  navigator.serviceWorker.controller!.postMessage("fixture:full-gets", [channel.port2]);
}));
test("single tap announces queued progress before persistence and requires no confirmation", async ({ page, context }) => {
  await context.addInitScript(() => {
    Object.defineProperty(navigator.storage, "persist", { value: () => new Promise(resolve => {
      (window as any).persistenceCalls = ((window as any).persistenceCalls || 0) + 1;
      (window as any).finishPersistence = () => resolve(false);
    }) });
  });
  await fixture(context);
  await page.goto("/");
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await page.getByRole("button", { name: /Offline status:/ }).click();
  const download = page.getByRole("button", { name: /^Download full collection/ });
  await expect(download).toHaveText(`Download full collection — ${payload.length} bytes`);
  await expect(download).toHaveAccessibleDescription(/Automatic updates may use mobile data\./);
  await download.click();
  await page.evaluate(() => (document.querySelector("[data-download]") as HTMLButtonElement).click());
  expect(await page.evaluate(() => (window as any).persistenceCalls)).toBe(1);
  await expect(page.getByRole("progressbar", { name: "Collection download progress" })).toBeVisible();
  await expect(page.getByRole("progressbar")).not.toHaveAttribute("value");
  await expect(page.locator("[data-transfer-announcement]")).toContainText("queued");
  await expect(page.getByRole("button", { name: "Confirm collection download" })).toHaveCount(0);
  expect(await gets(page)).toBe(0);
  await page.evaluate(() => (window as any).finishPersistence());
  await expect(page.getByRole("button", { name: "Offline status: Ready", exact: true })).toBeVisible();
  await expect(page.getByRole("status", { name: "Combined offline readiness" })).toHaveText("Ready");
  expect(await gets(page)).toBe(1);
});
async function workerMessage(page: Page, message: unknown) {
  return page.evaluate(message => new Promise<any>(resolve => {
    const channel = new MessageChannel();
    channel.port1.onmessage = event => { channel.port1.close(); resolve(event.data); };
    navigator.serviceWorker.controller!.postMessage(message, [channel.port2]);
  }), message);
}
async function combined(page: Page, label: string) {
  await expect(page.getByRole("button", { name: `Offline status: ${label}`, exact: true })).toBeVisible();
  const headline = page.getByRole("status", { name: "Combined offline readiness" });
  await expect(headline).toHaveText(label);
  await expect(headline).toHaveAttribute("data-state", { "Ready": "ready", "Not ready": "not-ready", "Error": "error" }[label]!);
}
async function install(page: Page) {
  await page.getByRole("button", { name: /^Download full collection/ }).click();
  await expect(page.locator("[data-offline-database]")).toContainText("available offline");
}
async function open(page: Page) {
  await page.goto("/");
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await page.getByRole("button", { name: /Offline status:/ }).click();
  await page.getByText("Advanced", { exact: true }).click();
}

test("action help is keyboard/touch accessible without consent or removal side effects", async ({ page, context }) => {
  await fixture(context); await open(page);
  for (const name of ["Download full collection", "Recheck resources", "Check for collection updates", "Repair required resources", "Export / restore Suite personal backup"]) {
    const help = page.getByRole("button", { name: `About ${name}`, exact: true });
    await help.focus(); await page.keyboard.press("Enter");
    await expect(help).toBeFocused();
    await expect(help).toHaveAttribute("aria-expanded", "true");
    const id = await help.getAttribute("aria-controls");
    await expect(page.locator(`#${id}`)).toBeVisible();
    await help.click();
    await expect(help).toHaveAttribute("aria-expanded", "false");
  }
  expect(await gets(page)).toBe(0);
  await install(page);
  await combined(page, "Ready");
  for (const name of ["Repair installed collection", "Remove full collection"]) {
    const help = page.getByRole("button", { name: `About ${name}`, exact: true });
    if (test.info().project.name === "mobile-chromium") await help.tap();
    else await help.click();
    await expect(help).toHaveAttribute("aria-expanded", "true");
  }
  await page.evaluate(() => localStorage.setItem("fixture-personal-work", "preserve"));
  await page.getByRole("button", { name: "Remove full collection", exact: true }).click();
  await page.getByRole("button", { name: "About Confirm collection removal", exact: true }).click();
  await page.getByRole("button", { name: "Keep collection", exact: true }).click();
  await expect(page.getByRole("button", { name: "Remove full collection", exact: true })).toBeFocused();
  expect(await gets(page)).toBe(1);
  await combined(page, "Ready");
  expect(await page.evaluate(() => localStorage.getItem("fixture-personal-work"))).toBe("preserve");
});

for (const theme of ["light", "dark"]) {
  test(`${theme} combined states and error recovery remain accessible at 320px`, async ({ page, context }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await context.addInitScript(theme => localStorage.setItem("offline-chess.theme.v1", theme), theme);
    await fixture(context); await open(page);
    await combined(page, "Not ready");
    await install(page); await combined(page, "Ready");
    await page.getByText("Advanced", { exact: true }).click();
    await workerMessage(page, { type: "fixture:latest", descriptor: { ...release, bytes: 0 }, bytes: [...payload] });
    // The worker reports an eligible foreground metadata failure without
    // needing the player to expose diagnostics.
    await workerMessage(page, { type: "suite:collection-check" });
    await page.getByRole("button", { name: "Recheck resources", exact: true }).click();
    await combined(page, "Error");
    await expect(page.locator("[data-feedback]")).toBeVisible();
    const recovery = page.getByRole("button", { name: "Check for collection updates", exact: true });
    await expect(recovery).toBeVisible();
    const help = page.getByRole("button", { name: "About Check for collection updates", exact: true });
    await help.click(); await expect(help).toHaveAttribute("aria-expanded", "true");
    expect(await page.getByRole("dialog").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await workerMessage(page, { type: "fixture:latest", descriptor: release, bytes: [...payload] });
    await recovery.click(); await combined(page, "Ready");
    await expect(page.getByRole("button", { name: "Recheck resources", exact: true })).toBeFocused();
    expect(await gets(page)).toBe(1);
  });
}

test("missing release size offers metadata recovery but no informed Download", async ({ page, context }) => {
  await context.route("**/sw.js*", route => route.fulfill({
    contentType: "application/javascript",
    body: readFileSync(new URL("../../dist/sw.js", import.meta.url), "utf8")
      .replace(/const BUILT_COLLECTION = .*;/, "const BUILT_COLLECTION = null;"),
  }));
  await open(page);
  await expect(page.getByRole("button", { name: /^Download full collection/ })).toBeHidden();
  await expect(page.locator("[data-feedback]")).toContainText("Download size is unavailable");
  await combined(page, "Not ready");
});

test("collection-only storage failure updates both headlines and local recovery clears Error", async ({ page, context }) => {
  await fixture(context, false, `
    let fixtureReadFailure = false;
    const originalStatus = collectionStatus;
    collectionStatus = async () => {
      if (fixtureReadFailure) throw new Error("Fixture collection storage read denied");
      return originalStatus();
    };
    self.addEventListener("message", event => {
      if (event.data?.type === "fixture:read-failure") {
        fixtureReadFailure = event.data.fail;
        event.waitUntil(notify("suite:collection-progress").then(() => event.ports[0].postMessage(true)));
      }
    });
  `);
  await open(page); await install(page);
  await workerMessage(page, { type: "fixture:read-failure", fail: true });
  await combined(page, "Error");
  await expect(page.locator("[data-tools]")).toHaveText("Tools: usable offline.");
  await workerMessage(page, { type: "fixture:read-failure", fail: false });
  await page.getByRole("button", { name: "Recheck resources", exact: true }).click();
  await combined(page, "Ready");
});

test("a delayed old verification cannot overwrite a completed collection operation", async ({ page, context }) => {
  await fixture(context, false, `
    let delayNext = false, releaseDelayed;
    self.addEventListener("message", event => {
      if (event.data === "fixture:delay-next") { delayNext = true; event.ports[0].postMessage(true); }
      if (event.data === "fixture:release-delayed") { releaseDelayed?.(); event.ports[0].postMessage(true); }
      if (event.data?.type === "suite:verify-tools" && delayNext) {
        delayNext = false; event.stopImmediatePropagation();
        event.waitUntil((async () => {
          const result = { ...await requiredStatus(), database: await collectionStatus() };
          await new Promise(resolve => { releaseDelayed = resolve; });
          event.ports[0].postMessage(result);
        })());
      }
    });
  `);
  await open(page);
  await expect(page.locator("[data-tools]")).toHaveText("Tools: usable offline.");
  await workerMessage(page, "fixture:delay-next");
  await page.getByRole("button", { name: "Recheck resources", exact: true }).click();
  await expect(page.locator("[data-feedback]")).toContainText("Checking");
  await install(page);
  await combined(page, "Ready");
  await workerMessage(page, "fixture:release-delayed");
  await combined(page, "Ready");
});

test("authoritative Recheck outranks a delayed cached progress snapshot after eviction", async ({ page, context }) => {
  await fixture(context, false, `
    let holdStatus = false, holdVerify = false, releaseStatus, releaseVerify;
    self.addEventListener("message", event => {
      const type = event.data?.type;
      if (type === "fixture:hold-status") {
        holdStatus = true;
        event.waitUntil(notify("suite:collection-progress").then(() => event.ports[0].postMessage(true)));
      }
      if (type === "fixture:hold-verify") { holdVerify = true; event.ports[0].postMessage(true); }
      if (type === "fixture:held-status") event.ports[0].postMessage(!!releaseStatus);
      if (type === "fixture:held-verify") event.ports[0].postMessage(!!releaseVerify);
      if (type === "fixture:release-status") { releaseStatus(); event.ports[0].postMessage(true); }
      if (type === "fixture:release-verify") { releaseVerify(); event.ports[0].postMessage(true); }
      if (type === "suite:collection-status" && holdStatus) {
        holdStatus = false; event.stopImmediatePropagation();
        event.waitUntil((async () => {
          const result = await collectionStatus(false);
          await new Promise(resolve => { releaseStatus = resolve; });
          event.ports[0].postMessage({ ...result, job: { ...result.job, stage: "paused", reason: "Fixture delayed cached status." } });
        })());
      }
      if (type === "suite:verify-tools" && holdVerify) {
        holdVerify = false; event.stopImmediatePropagation();
        event.waitUntil((async () => {
          const result = { ...await requiredStatus(), database: await collectionStatus() };
          await new Promise(resolve => { releaseVerify = resolve; });
          event.ports[0].postMessage(result);
        })());
      }
    });
  `);
  await open(page); await install(page); await combined(page, "Ready");
  await workerMessage(page, { type: "fixture:hold-status" });
  await expect.poll(() => workerMessage(page, { type: "fixture:held-status" })).toBe(true);
  await page.evaluate(() => new Promise<void>(resolve => {
    const request = indexedDB.open("offline-chess-collections-v1", 1);
    request.onsuccess = () => {
      const db = request.result, tx = db.transaction("chunks", "readwrite");
      tx.objectStore("chunks").clear();
      tx.oncomplete = () => { db.close(); resolve(); };
    };
  }));
  await workerMessage(page, { type: "fixture:hold-verify" });
  await page.getByRole("button", { name: "Recheck resources", exact: true }).click();
  await expect.poll(() => workerMessage(page, { type: "fixture:held-verify" })).toBe(true);
  await workerMessage(page, { type: "fixture:release-status" });
  await expect(page.locator("[data-collection-job]")).toContainText("Fixture delayed cached status");
  await workerMessage(page, { type: "fixture:release-verify" });
  await expect(page.locator("[data-offline-database]")).toContainText("incomplete");
  await combined(page, "Not ready");
});

test("an unrelated foreground check cannot suppress a pending explicit download refusal", async ({ page, context }) => {
  await fixture(context, false, `
    let releaseRefusal, foregroundDone = false;
    const foregroundCommand = collectionCommand;
    collectionCommand = async command => {
      const result = await foregroundCommand(command);
      if (command.type === "suite:collection-foreground") foregroundDone = true;
      return result;
    };
    self.addEventListener("message", event => {
      if (event.data?.type === "suite:collection-download") {
        foregroundDone = false; event.stopImmediatePropagation();
        event.waitUntil(new Promise(resolve => {
          releaseRefusal = () => {
            event.ports[0].postMessage({ state: "failure", reason: "Fixture explicit release refusal. Review the disclosed release." });
            resolve();
          };
        }));
      }
      if (event.data === "fixture:refusal-held") event.ports[0].postMessage(!!releaseRefusal);
      if (event.data === "fixture:foreground-done") event.ports[0].postMessage(foregroundDone);
      if (event.data === "fixture:release-refusal") { releaseRefusal(); event.ports[0].postMessage(true); }
    });
  `);
  await open(page);
  await page.getByRole("button", { name: /^Download full collection/ }).click();
  await expect.poll(() => workerMessage(page, "fixture:refusal-held")).toBe(true);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => workerMessage(page, "fixture:foreground-done")).toBe(true);
  await workerMessage(page, "fixture:release-refusal");
  await expect(page.locator("[data-feedback]")).toContainText("Fixture explicit release refusal");
  await combined(page, "Error");
  expect(await gets(page)).toBe(0);
});

test("unknown worker totals remain indeterminate and pause help does not pause", async ({ page, context }) => {
  await fixture(context, false, `
    const knownTotalJob = setJob;
    setJob = job => knownTotalJob({ ...job, total: undefined });
    const streamingFetch = self.fetch;
    self.fetch = async (input, options) => {
      const url = new URL(typeof input === "string" ? input : input.url, self.location.origin);
      if (!url.pathname.endsWith("/puzzle-index.generated.jsonl.gz")) return streamingFetch(input, options);
      fullGets++; let sent = false;
      return new Response(new ReadableStream({
        start(controller) { options.signal.addEventListener("abort", () => controller.error(new DOMException("Paused", "AbortError")), {once:true}); },
        pull(controller) {
          if (!sent) { sent = true; controller.enqueue(fixturePayload.subarray(0,512)); }
          else return new Promise(() => {});
        }
      }));
    };
  `, 512);
  await open(page);
  await page.getByRole("button", { name: /^Download full collection/ }).click();
  await expect(page.locator("[data-collection-job]")).toContainText("downloading: 512");
  await expect(page.getByRole("progressbar")).not.toHaveAttribute("value");
  const help = page.getByRole("button", { name: "About Pause collection download", exact: true });
  await help.click();
  await expect(help).toHaveAttribute("aria-expanded", "true");
  expect((await workerMessage(page, { type: "suite:collection-status" })).job.stage).toBe("downloading");
  await page.getByRole("button", { name: "Pause collection download", exact: true }).click();
  await expect(page.locator("[data-collection-job]")).toContainText("paused");
  await combined(page, "Not ready");
});

test("refresh progress and a requested pause retain Ready for the working snapshot", async ({ page, context }) => {
  await fixture(context, false, `
    let stallRefresh = false;
    const refreshFetch = self.fetch;
    self.addEventListener("message", event => {
      if (event.data === "fixture:stall-refresh") { stallRefresh = true; event.ports[0].postMessage(true); }
    });
    self.fetch = async (input, options) => {
      const url = new URL(typeof input === "string" ? input : input.url, self.location.origin);
      if (!stallRefresh || !url.pathname.endsWith("/puzzle-index.generated.jsonl.gz")) return refreshFetch(input, options);
      fullGets++; let sent = false;
      return new Response(new ReadableStream({
        start(controller) { options.signal.addEventListener("abort", () => controller.error(new DOMException("Paused", "AbortError")), {once:true}); },
        pull(controller) {
          if (!sent) { sent = true; controller.enqueue(fixturePayload.subarray(0,512)); }
          else return new Promise(() => {});
        }
      }));
    };
  `, 512);
  await open(page); await install(page); await combined(page, "Ready");
  const bytes = gzipSync(Buffer.concat([readFileSync(new URL("../../apps/woodpecker/apps/generator/public/puzzle-index.jsonl", import.meta.url)), Buffer.from("\n")]));
  const hash = createHash("sha256").update(bytes).digest("hex");
  await workerMessage(page, { type: "fixture:latest", descriptor: { ...release, release: hash, digest: hash, bytes: bytes.length,
    url: `${release.url.split("?")[0]}?release=${hash}`, chunks: [{ bytes: bytes.length, digest: hash }] }, bytes: [...bytes] });
  await workerMessage(page, "fixture:stall-refresh");
  await page.getByRole("button", { name: "Check for collection updates", exact: true }).click();
  // The candidate has one full-size chunk: partial bytes have not yet
  // passed checkpoint validation, so the worker honestly reports zero.
  await expect(page.locator("[data-collection-job]")).toContainText("downloading: 0 /");
  await combined(page, "Ready");
  await page.getByRole("button", { name: "Pause collection download", exact: true }).click();
  await expect(page.locator("[data-collection-job]")).toContainText("paused");
  await combined(page, "Ready");
  expect((await workerMessage(page, { type: "suite:collection-status" })).active).toBe(release.release);
});

test("opening readiness and HEAD never transfer the full collection; explicit consent enables offline generation", async ({ page, context }) => {
  await fixture(context);
  await open(page);
  await page.getByRole("button", { name: "Recheck resources", exact: true }).click();
  await page.evaluate(() => fetch("/woodpecker-generator/puzzle-index.generated.jsonl.gz", { method: "HEAD" }));
  expect(await gets(page)).toBe(0);
  await expect(page.getByRole("dialog")).toContainText("Automatic updates may use mobile data.");
  expect(await gets(page)).toBe(0);
  await page.getByRole("button", { name: /^Download full collection/ }).click();
  await expect(page.locator("[data-offline-database]")).toContainText("available offline");
  expect(await gets(page)).toBe(1);
  await context.setOffline(true);
  await page.goto("/woodpecker-generator/");
  await page.getByLabel("Puzzles", { exact: true }).fill("1");
  await page.getByRole("button", { name: "Generate puzzle set" }).click();
  await expect(page.getByRole("button", { name: "Export JSON" })).toBeVisible();
});

test("equal-size corrupt collection is not promoted and can be retried", async ({ page, context }) => {
  await fixture(context, true);
  await open(page);
  await page.getByRole("button", { name: /^Download full collection/ }).click();
  await expect(page.locator("[data-collection-job]")).toContainText("integrity");
  await combined(page, "Error");
  await page.getByRole("button", { name: "Recheck resources", exact: true }).click();
  await combined(page, "Error");
  await expect(page.locator("[data-offline-database]")).not.toContainText("available offline");
});

test("recognized legacy bytes are verified and adopted without a body redownload", async ({ page, context }) => {
  await fixture(context);
  await open(page);
  await page.evaluate(async ({ manifest, bytes }) => {
    const cache = await caches.open("offline-chess-suite-v1-123456789abc");
    await cache.put("/woodpecker-generator/puzzle-index.generated-manifest.json", new Response(JSON.stringify(manifest)));
    await cache.put("/woodpecker-generator/puzzle-index.generated.jsonl.gz", new Response(new Uint8Array(bytes)));
  }, { manifest, bytes: [...payload] });
  await page.getByRole("button", { name: "Check for collection updates", exact: true }).click();
  await expect(page.locator("[data-offline-database]")).toContainText("available offline");
  expect(await gets(page)).toBe(0);
  await page.reload();
  await page.getByRole("button", { name: "Offline status: Ready", exact: true }).click();
  await expect(page.locator("[data-offline-database]")).toContainText("available offline");
  expect(await gets(page)).toBe(0);
});

test("insufficient space refuses the first body transfer without clearing unrelated data", async ({ page, context }) => {
  await fixture(context, false, `Object.defineProperty(self.navigator.storage, "estimate", {value: async () => ({usage: 999, quota: 1000})});`);
  await open(page);
  await page.getByRole("button", { name: /^Download full collection/ }).click();
  await expect(page.locator("[data-collection-job]")).toContainText("Insufficient space");
  expect(await gets(page)).toBe(0);
  await expect(page.getByRole("button", { name: "Offline status: Error", exact: true })).toBeVisible();
});

test("concurrent explicit downloads share one verified transfer", async ({ page, context }) => {
  await fixture(context);
  await open(page);
  const other = await context.newPage();
  await other.goto("/");
  await other.getByRole("button", { name: "Offline status: Not ready", exact: true }).click();
  await Promise.all([page, other].map(tab => tab.getByRole("button", { name: /^Download full collection/ }).click()));
  for (const tab of [page, other]) await expect(tab.locator("[data-offline-database]")).toContainText("available offline");
  expect(await gets(page)).toBe(1);
});

test("first-download activation stays bound to the size and release actually disclosed", async ({ page, context }) => {
  await context.addInitScript(() => {
    Object.defineProperty(navigator.storage, "persist", { value: () => new Promise(resolve => {
      (window as any).finishPersistence = () => resolve(false);
    }) });
  });
  await fixture(context);
  await open(page);
  await expect(page.getByRole("button", { name: /^Download full collection/ })).toContainText(`${payload.length} bytes`);
  await page.getByRole("button", { name: /^Download full collection/ }).click();
  const bytes = gzipSync(Buffer.concat([readFileSync(new URL("../../apps/woodpecker/apps/generator/public/puzzle-index.jsonl", import.meta.url)), Buffer.from("\n")]));
  const digest = createHash("sha256").update(bytes).digest("hex");
  const descriptor = { ...release, bytes: bytes.length, release: digest, digest,
    url: `${release.url.split("?")[0]}?release=${digest}`, chunks: [{ bytes: bytes.length, digest }] };
  await page.evaluate(({ descriptor, bytes }) => new Promise(resolve => {
    const channel = new MessageChannel(); channel.port1.onmessage = () => { channel.port1.close(); resolve(true); };
    navigator.serviceWorker.controller!.postMessage({ type: "fixture:latest", descriptor, bytes }, [channel.port2]);
  }), { descriptor, bytes: [...bytes] });
  await page.getByRole("button", { name: "Check for collection updates", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Download full collection/ })).toContainText(`${bytes.length} bytes`);
  await page.evaluate(() => (window as any).finishPersistence());
  await expect(page.locator("[data-feedback]")).toContainText("Release changed");
  expect(await gets(page)).toBe(0);
  await expect(page.getByRole("button", { name: /^Download full collection/ })).toContainText(`${bytes.length} bytes`);
  // Fresh approval in another tab also resolves this tab's obsolete refusal.
  const retry = await context.newPage();
  await open(retry);
  await expect(retry.getByRole("button", { name: /^Download full collection/ })).toContainText(`${bytes.length} bytes`);
  await retry.getByRole("button", { name: /^Download full collection/ }).click();
  await retry.evaluate(() => (window as any).finishPersistence());
  await expect(page.locator("[data-offline-database]")).toContainText("available offline");
  await combined(page, "Ready");
  expect(await gets(page)).toBe(1);
});

for (const rejectRange of [false, true]) {
  test(`interrupted collection ${rejectRange ? "restarts on invalid range identity" : "resumes only the validated byte range"}`, async ({ page, context }) => {
    await fixture(context, false, `
      let attempt = 0; const ranges = []; const normalFetch = self.fetch;
      self.fetch = async (input, options) => {
        const url = new URL(typeof input === "string" ? input : input.url, self.location.origin);
        if (!url.pathname.endsWith("/puzzle-index.generated.jsonl.gz")) return normalFetch(input, options);
        fullGets++;
        const range = new Headers(options?.headers).get("Range"); ranges.push(range);
        if (++attempt === 1) {
          let sent = false;
          return new Response(new ReadableStream({pull(controller) {
            if (!sent) { sent = true; controller.enqueue(fixturePayload.subarray(0, 512)); }
            else controller.error(new Error("Fixture connection interrupted"));
          }}), {headers: {"ETag": '"fixture-v1"'}});
        }
        if (range) return new Response(fixturePayload.subarray(512), {status: 206,
          headers: {"ETag": ${rejectRange ? `'"changed"'` : `'"fixture-v1"'`}, "Content-Range": "bytes 512-${payload.length - 1}/${payload.length}"}});
        return new Response(fixturePayload, {headers: {"ETag": '"fixture-v1"'}});
      };
      self.addEventListener("message", event => {if(event.data === "fixture:ranges") event.ports[0].postMessage(ranges);});
    `, 512);
    await open(page);
    await page.getByRole("button", { name: /^Download full collection/ }).click();
    await expect(page.locator("[data-collection-job]")).toContainText("interrupted");
    await page.getByRole("button", { name: /^Download full collection/ }).click();
    await expect(page.locator("[data-offline-database]")).toContainText("available offline");
    const ranges = await page.evaluate(() => new Promise(resolve => {
      const channel = new MessageChannel(); channel.port1.onmessage = event => { channel.port1.close(); resolve(event.data); };
      navigator.serviceWorker.controller!.postMessage("fixture:ranges", [channel.port2]);
    }));
    expect(ranges).toEqual(rejectRange ? [null, "bytes=512-", null] : [null, "bytes=512-"]);
  });
}

for (const network of ["cellular", "unknown"]) {
  test(`installed collections refresh on ${network} connectivity and retain the local release on corruption`, async ({ page, context }) => {
    await fixture(context, false, `Object.defineProperty(self.navigator, "connection", {value: ${network === "cellular" ? '{type: "cellular"}' : "undefined"}});`);
    await open(page);
    await page.getByRole("button", { name: /^Download full collection/ }).click();
    await expect(page.locator("[data-offline-database]")).toContainText("available offline");
    const nextPayload = gzipSync(Buffer.concat([readFileSync(new URL("../../apps/woodpecker/apps/generator/public/puzzle-index.jsonl", import.meta.url)), Buffer.from("\n")]));
    const nextDigest = createHash("sha256").update(nextPayload).digest("hex");
    const next = { ...release, bytes: nextPayload.length, digest: nextDigest, release: nextDigest,
      url: `${release.url.split("?")[0]}?release=${nextDigest}`, chunks: [{ bytes: nextPayload.length, digest: nextDigest }] };
    const corrupt = [...nextPayload]; corrupt[10] ^= 1;
    await page.evaluate(({ descriptor, bytes }) => new Promise(resolve => {
      const channel = new MessageChannel(); channel.port1.onmessage = () => { channel.port1.close(); resolve(true); };
      navigator.serviceWorker.controller!.postMessage({ type: "fixture:latest", descriptor, bytes }, [channel.port2]);
    }), { descriptor: next, bytes: corrupt });
    // Reconnect is an eligible execution opportunity, not an explicit transfer.
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect(page.locator("[data-collection-job]")).toContainText("integrity");
    await expect(page.locator("[data-offline-database]")).toContainText("available offline");
    await combined(page, "Error");
    await page.getByRole("button", { name: "Recheck resources", exact: true }).click();
    await combined(page, "Error");
    expect(await gets(page)).toBe(2);
    await page.evaluate(({ descriptor, bytes }) => new Promise(resolve => {
      const channel = new MessageChannel(); channel.port1.onmessage = () => { channel.port1.close(); resolve(true); };
      navigator.serviceWorker.controller!.postMessage({ type: "fixture:latest", descriptor, bytes }, [channel.port2]);
    }), { descriptor: next, bytes: [...nextPayload] });
    await page.getByRole("button", { name: "Check for collection updates", exact: true }).click();
    await expect(page.locator("[data-offline-database]")).toContainText(nextDigest.slice(0, 12));
    await combined(page, "Ready");
    expect(await gets(page)).toBe(3);
  });
}

for (const fault of ["chunks", "promotion"]) {
  test(`actual ${fault} quota failure retains the active collection and retries safely`, async ({ page, context }) => {
    await fixture(context, false, `
      let failWrite = false;
      const fixturePut = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function(value, key) {
        if (failWrite && this.transaction.db.name === "offline-chess-collections-v1" &&
          ${fault === "chunks" ? 'this.name === "chunks"' : 'this.name === "meta" && key === "active"'}) {
          failWrite = false; throw new DOMException("Fixture quota exhausted", "QuotaExceededError");
        }
        return fixturePut.apply(this, arguments);
      };
      self.addEventListener("message", event => { if (event.data === "fixture:fail-write") { failWrite = true; event.ports[0].postMessage(true); } });
    `);
    await open(page); await install(page);
    await page.evaluate(() => localStorage.setItem("offline-chess.theme.v1", "light"));
    const bytes = gzipSync(Buffer.concat([readFileSync(new URL("../../apps/woodpecker/apps/generator/public/puzzle-index.jsonl", import.meta.url)), Buffer.from("\n")]));
    const hash = createHash("sha256").update(bytes).digest("hex");
    await workerMessage(page, { type: "fixture:latest", descriptor: { ...release, release: hash, digest: hash, bytes: bytes.length,
      url: `${release.url.split("?")[0]}?release=${hash}`, chunks: [{ bytes: bytes.length, digest: hash }] }, bytes: [...bytes] });
    await workerMessage(page, "fixture:fail-write");
    await page.getByRole("button", { name: "Check for collection updates", exact: true }).click();
    await expect(page.locator("[data-collection-job]")).toContainText("quota");
    expect(await page.evaluate(() => localStorage.getItem("offline-chess.theme.v1"))).toBe("light");
    const status = await workerMessage(page, { type: "suite:collection-status" });
    expect(status.active).toBe(release.release);
    await expect(page.locator("[data-offline-database]")).toContainText("available offline");
    await expect.poll(() => page.evaluate(url => fetch(url).then(async response => [...new Uint8Array(await response.arrayBuffer())]), release.url)).toEqual([...payload]);
    await page.getByRole("button", { name: "Check for collection updates", exact: true }).click();
    await expect(page.locator("[data-offline-database]")).toContainText(hash.slice(0, 12));
  });
}

test("removal requires confirmation, preserves a pinned reader and clears automatic eligibility", async ({ page, context }) => {
  await fixture(context);
  await open(page); await install(page);
  // Pin this immutable release as Generator does when beginning a generation.
  await page.evaluate(() => fetch("/woodpecker-generator/puzzle-index.generated-manifest.json").then(response => response.json()));
  await page.getByRole("button", { name: "Remove full collection", exact: true }).click();
  await page.getByRole("button", { name: "Keep collection", exact: true }).click();
  expect((await workerMessage(page, { type: "suite:collection-status" })).active).toBe(digest);
  await page.getByRole("button", { name: "Remove full collection", exact: true }).click();
  await page.getByRole("button", { name: "Confirm collection removal", exact: true }).click();
  await expect(page.locator("[data-offline-database]")).toContainText("unavailable");
  const bytes = await page.evaluate(url => fetch(url).then(async response => ({ status: response.status, bytes: (await response.arrayBuffer()).byteLength })), release.url);
  expect(bytes).toEqual({ status: 200, bytes: payload.length });
  await page.getByRole("button", { name: "Check for collection updates", exact: true }).click();
  expect(await gets(page)).toBe(1);
  await install(page);
});

for (const variation of ["malformed", "incompatible", "stale-manifest", "partial-legacy"]) {
  test(`${variation} metadata or legacy bytes are never silently promoted or redownloaded`, async ({ page, context }) => {
    await fixture(context);
    await open(page);
    if (variation.endsWith("legacy") || variation === "stale-manifest") {
      await page.evaluate(async ({ manifest, bytes, stale }) => {
        const cache = await caches.open("offline-chess-suite-v1-123456789abc");
        await cache.put("/woodpecker-generator/puzzle-index.generated-manifest.json", new Response(JSON.stringify(stale ? { ...manifest, recordCount: 999 } : manifest)));
        await cache.put("/woodpecker-generator/puzzle-index.generated.jsonl.gz", new Response(new Uint8Array(bytes)));
      }, { manifest, bytes: variation === "partial-legacy" ? [...payload.subarray(0, 30)] : [...payload], stale: variation === "stale-manifest" });
    } else {
      await workerMessage(page, { type: "fixture:latest", descriptor: variation === "malformed"
        ? { ...release, bytes: payload.length + 1 } : { ...release, format: 99 }, bytes: [...payload] });
    }
    await page.getByRole("button", { name: "Check for collection updates", exact: true }).click();
    await expect(page.locator("[data-offline-database]")).not.toContainText("available offline");
    expect(await gets(page)).toBe(0);
    if (variation.endsWith("legacy") || variation === "stale-manifest") {
      expect(await page.evaluate(async () => !!await (await caches.open("offline-chess-suite-v1-123456789abc")).match("/woodpecker-generator/puzzle-index.generated.jsonl.gz"))).toBe(true);
    }
  });
}

test("daily schedule and incompatible update keep the local snapshot independent from candidate status", async ({ page, context }) => {
  await fixture(context);
  await open(page); await install(page);
  await page.getByRole("button", { name: "Check for collection updates", exact: true }).click();
  const next = { ...release, format: 99 };
  await workerMessage(page, { type: "fixture:latest", descriptor: next, bytes: [...payload] });
  await workerMessage(page, { type: "suite:collection-foreground" });
  expect((await workerMessage(page, { type: "suite:collection-status" })).job.stage).toBe("complete");
  await page.getByRole("button", { name: "Check for collection updates", exact: true }).click();
  await expect(page.locator("[data-collection-job]")).toContainText("incompatible");
  await expect(page.locator("[data-offline-database]")).toContainText("available offline");
  await expect(page.locator("[data-storage]")).toContainText("retained / staged bytes");
  await expect(page.locator("[data-recency]")).not.toContainText("Full integrity verification: not recorded");
  expect(await gets(page)).toBe(1);
});

for (const persistence of ["granted", "denied", "unsupported", "unavailable"]) {
  test(`readiness reports ${persistence} persistence without blocking an explicit install`, async ({ page, context }) => {
    await context.addInitScript(persistence => {
      Object.defineProperty(navigator.storage, "persist", { value: persistence === "unsupported" ? undefined : async () => {
        if (persistence === "unavailable") throw new Error("fixture API failure");
        return persistence === "granted";
      } });
    }, persistence);
    await fixture(context); await open(page); await install(page);
    await expect(page.locator("[data-storage]")).toContainText(`Persistent storage: ${persistence}`);
    await expect(page.locator("[data-storage]")).toContainText("cannot guarantee against eviction");
  });
}

test("terminated worker resumes durable checkpoints under a new writer", async ({ page, context }) => {
  await fixture(context, false, `
    const resumeFetch = self.fetch;
    self.fetch = async (input, options) => {
      const url = new URL(typeof input === "string" ? input : input.url, self.location.origin);
      if (!url.pathname.endsWith("/puzzle-index.generated.jsonl.gz")) return resumeFetch(input, options);
      fullGets++;
      if (!await readMeta("fixtureInterrupted")) {
        await writeMeta("fixtureInterrupted", true);
        let sent = false;
        return new Response(new ReadableStream({pull(controller) {
          if (!sent) { sent = true; controller.enqueue(fixturePayload.subarray(0, 512)); }
          else return new Promise(() => {});
        }}), { headers: { ETag: '"fixture-v1"' } });
      }
      const range = new Headers(options?.headers).get("Range");
      await writeMeta("fixtureResumedRange", range);
      return new Response(range ? fixturePayload.subarray(512) : fixturePayload, {
        status: range ? 206 : 200, headers: { ETag: '"fixture-v1"', ...(range ? {"Content-Range": "bytes 512-${payload.length - 1}/${payload.length}"} : {}) }
      });
    };
  `, 512);
  const cdp = await context.newCDPSession(page);
  let versionId: string | undefined;
  cdp.on("ServiceWorker.workerVersionUpdated", ({ versions }) => {
    for (const version of versions) if (version.scriptURL.includes("/sw.js") && version.status === "activated") versionId = version.versionId;
  });
  await cdp.send("ServiceWorker.enable");
  await open(page);
  await page.getByRole("button", { name: /^Download full collection/ }).click();
  await expect(page.locator("[data-collection-job]")).toContainText("512 /");
  expect(versionId).toBeTruthy();
  await cdp.send("ServiceWorker.stopWorker", { versionId: versionId! });
  await page.reload();
  await page.getByRole("button", { name: /Offline status:/ }).click();
  await expect(page.locator("[data-offline-database]")).toContainText("available offline");
  const range = await page.evaluate(() => new Promise(resolve => {
    const request = indexedDB.open("offline-chess-collections-v1", 1);
    request.onsuccess = () => {
      const db = request.result, tx = db.transaction("meta", "readonly");
      const get = tx.objectStore("meta").get("fixtureResumedRange");
      tx.oncomplete = () => { db.close(); resolve(get.result); };
    };
  }));
  expect(range).toBe("bytes=512-");
  await cdp.detach();
});

test("unknown storage estimates require a release-scoped explicit attempt, not automatic refresh", async ({ page, context }) => {
  await fixture(context, false, 'Object.defineProperty(self.navigator.storage, "estimate", { value: async () => ({}) });');
  await open(page); await install(page);
  const bytes = gzipSync(Buffer.concat([readFileSync(new URL("../../apps/woodpecker/apps/generator/public/puzzle-index.jsonl", import.meta.url)), Buffer.from("\n")]));
  const hash = createHash("sha256").update(bytes).digest("hex");
  await workerMessage(page, { type: "fixture:latest", descriptor: { ...release, release: hash, digest: hash, bytes: bytes.length,
    url: `${release.url.split("?")[0]}?release=${hash}`, chunks: [{ bytes: bytes.length, digest: hash }] }, bytes: [...bytes] });
  await page.getByRole("button", { name: "Check for collection updates", exact: true }).click();
  await expect(page.locator("[data-collection-job]")).toContainText("Storage estimate unavailable");
  await expect(page.locator("[data-offline-database]")).toContainText("available offline");
  expect(await gets(page)).toBe(1);
  await page.getByRole("button", { name: /^Retry \/ repair collection/ }).click();
  await expect(page.locator("[data-offline-database]")).toContainText(hash.slice(0, 12));
  expect(await gets(page)).toBe(2);
});

test("local pinned generation survives successful promotion and superseded retirement", async ({ page, context }) => {
  await fixture(context); await open(page); await install(page);
  await page.evaluate(() => fetch("/woodpecker-generator/puzzle-index.generated-manifest.json").then(response => response.json()));
  const bytes = gzipSync(Buffer.concat([readFileSync(new URL("../../apps/woodpecker/apps/generator/public/puzzle-index.jsonl", import.meta.url)), Buffer.from("\n")]));
  const hash = createHash("sha256").update(bytes).digest("hex");
  await workerMessage(page, { type: "fixture:latest", descriptor: { ...release, release: hash, digest: hash, bytes: bytes.length,
    url: `${release.url.split("?")[0]}?release=${hash}`, chunks: [{ bytes: bytes.length, digest: hash }] }, bytes: [...bytes] });
  await page.getByRole("button", { name: "Check for collection updates", exact: true }).click();
  await expect(page.locator("[data-offline-database]")).toContainText(hash.slice(0, 12));
  const pinned = await page.evaluate(url => fetch(url).then(async response => [...new Uint8Array(await response.arrayBuffer())]), release.url);
  expect(pinned).toEqual([...payload]);
});

for (const legacy of ["offline-known", "offline-unknown", "quota", "unrecognized"]) {
  test(`${legacy} legacy adoption preserves originals and never establishes unverified consent`, async ({ page, context }) => {
    await fixture(context, false, legacy === "quota" ? 'Object.defineProperty(self.navigator.storage, "estimate", { value: async () => ({ usage: 999, quota: 1000 }) });' : "");
    if (legacy === "offline-unknown") {
      // The fixture descriptor is injected in the worker's built constant.
      await context.unroute("**/sw.js*");
      await context.route("**/sw.js*", route => route.fulfill({
        contentType: "application/javascript",
        body: readFileSync(new URL("../../dist/sw.js", import.meta.url), "utf8").replace(/const BUILT_COLLECTION = .*;/, "const BUILT_COLLECTION = null;"),
      }));
    }
    await open(page);
    const cacheName = legacy === "unrecognized" ? "unrelated-collection-cache" : "offline-chess-suite-v1-123456789abc";
    await page.evaluate(async ({ cacheName, manifest, bytes }) => {
      const cache = await caches.open(cacheName);
      await cache.put("/woodpecker-generator/puzzle-index.generated-manifest.json", new Response(JSON.stringify(manifest)));
      await cache.put("/woodpecker-generator/puzzle-index.generated.jsonl.gz", new Response(new Uint8Array(bytes)));
    }, { cacheName, manifest, bytes: [...payload] });
    if (legacy.startsWith("offline")) await context.setOffline(true);
    await workerMessage(page, { type: "suite:collection-foreground" });
    const status = await workerMessage(page, { type: "suite:collection-status" });
    expect(status.state).toBe(legacy === "offline-known" ? "available" : "unavailable");
    if (legacy === "offline-unknown") expect(status.reason).toContain("Authoritative release metadata");
    expect(await page.evaluate(async cacheName => !!await (await caches.open(cacheName)).match("/woodpecker-generator/puzzle-index.generated.jsonl.gz"), cacheName)).toBe(true);
    if (legacy !== "offline-unknown") expect(await gets(page)).toBe(0);
  });
}

test("cancelled stalled transfer defers automatic refresh and resumes on explicit retry", async ({ page, context }) => {
  await fixture(context, false, `
    let stalled = true;
    const cancellationFetch = self.fetch;
    self.fetch = async (input, options) => {
      const url = new URL(typeof input === "string" ? input : input.url, self.location.origin);
      if (!stalled || !url.pathname.endsWith("/puzzle-index.generated.jsonl.gz")) return cancellationFetch(input, options);
      fullGets++; let sent = false;
      return new Response(new ReadableStream({start(controller) {
        options.signal.addEventListener("abort", () => { stalled = false; controller.error(new DOMException("Paused", "AbortError")); }, {once:true});
      }, pull(controller) {
        if (!sent) { sent = true; controller.enqueue(fixturePayload.subarray(0,512)); }
        else return new Promise(() => {});
      }}), { headers: { ETag: '"fixture-v1"' } });
    };
  `, 512);
  await open(page);
  await page.getByRole("button", { name: /^Download full collection/ }).click();
  await expect(page.locator("[data-collection-job]")).toContainText("512 /");
  await expect(page.getByRole("progressbar", { name: "Collection download progress" })).toHaveAttribute("value", "512");
  await page.getByRole("button", { name: "Pause collection download", exact: true }).click();
  await expect(page.locator("[data-collection-job]")).toContainText("paused");
  const before = await gets(page);
  await workerMessage(page, { type: "suite:collection-foreground" });
  expect(await gets(page)).toBe(before);
  await page.getByRole("button", { name: "Check for collection updates", exact: true }).click();
  await expect(page.locator("[data-offline-database]")).toContainText("available offline");
});

test("evicted and same-size corrupt installed bytes can be repaired without changing personal history", async ({ page, context }) => {
  await fixture(context); await open(page); await install(page);
  for (const corruption of ["missing", "same-size"]) {
    await page.evaluate(async ({ corruption, size }) => {
      const request = indexedDB.open("offline-chess-collections-v1", 1);
      const db = await new Promise<IDBDatabase>(resolve => { request.onsuccess = () => resolve(request.result); });
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction("chunks", "readwrite"), store = tx.objectStore("chunks"), keys = store.getAllKeys();
        keys.onsuccess = () => corruption === "missing" ? store.delete(keys.result[0]) : store.put(new Blob([new Uint8Array(size)]), keys.result[0]);
        tx.oncomplete = () => resolve(); tx.onabort = () => reject(tx.error);
      }); db.close();
      localStorage.setItem("offline-chess.theme.v1", "light");
    }, { corruption, size: payload.length });
    await page.getByRole("button", { name: "Recheck resources", exact: true }).click();
    if (corruption === "missing") await expect(page.locator("[data-offline-database]")).toContainText("incomplete");
    await page.getByRole("button", { name: "Repair installed collection", exact: true }).click();
    await expect(page.locator("[data-offline-database]")).toContainText("available offline");
    await expect.poll(() => page.evaluate(url => fetch(url).then(async response => [...new Uint8Array(await response.arrayBuffer())]), release.url)).toEqual([...payload]);
    expect(await page.evaluate(() => localStorage.getItem("offline-chess.theme.v1"))).toBe("light");
  }
});

for (const boundary of ["verified-before-commit", "committed-before-notify"]) {
  test(`legacy adoption recovers after termination at ${boundary}`, async ({ page, context }) => {
    const hook = boundary === "verified-before-commit" ? `
      const originalFormat = validateFormat;
      validateFormat = async descriptor => {
        await originalFormat(descriptor);
        if (!await readMeta("fixturePaused")) { await writeMeta("fixturePaused", true); await new Promise(() => {}); }
      };` : `
      const originalNotify = notify;
      notify = async type => {
        if (!type && await readMeta("active") && !await readMeta("fixturePaused")) {
          await writeMeta("fixturePaused", true); await new Promise(() => {});
        }
        return originalNotify(type);
      };`;
    await fixture(context, false, hook);
    const cdp = await context.newCDPSession(page);
    let versionId: string | undefined;
    cdp.on("ServiceWorker.workerVersionUpdated", ({ versions }) => {
      for (const version of versions) if (version.scriptURL.includes("/sw.js") && version.status === "activated") versionId = version.versionId;
    });
    await cdp.send("ServiceWorker.enable");
    await open(page);
    await page.evaluate(async ({ manifest, bytes }) => {
      const cache = await caches.open("offline-chess-suite-v1-123456789abc");
      await cache.put("/woodpecker-generator/puzzle-index.generated-manifest.json", new Response(JSON.stringify(manifest)));
      await cache.put("/woodpecker-generator/puzzle-index.generated.jsonl.gz", new Response(new Uint8Array(bytes)));
    }, { manifest, bytes: [...payload] });
    await page.getByRole("button", { name: "Check for collection updates", exact: true }).click();
    await expect.poll(() => page.evaluate(() => new Promise(resolve => {
      const request = indexedDB.open("offline-chess-collections-v1", 1);
      request.onsuccess = () => {
        const db = request.result, tx = db.transaction("meta", "readonly"), get = tx.objectStore("meta").get("fixturePaused");
        tx.oncomplete = () => { db.close(); resolve(get.result); };
      };
    }))).toBe(true);
    await cdp.send("ServiceWorker.stopWorker", { versionId: versionId! });
    await page.reload();
    await page.getByRole("button", { name: /Offline status:/ }).click();
    await expect(page.locator("[data-offline-database]")).toContainText("available offline");
    expect(await gets(page)).toBe(0);
    expect(await page.evaluate(async () => !!await (await caches.open("offline-chess-suite-v1-123456789abc")).match("/woodpecker-generator/puzzle-index.generated.jsonl.gz"))).toBe(true);
    await cdp.detach();
  });
}

test("failed metadata checks back off without loops while the installed release stays usable", async ({ page, context }) => {
  await fixture(context); await open(page); await install(page);
  await workerMessage(page, { type: "fixture:latest", descriptor: { ...release, bytes: 0 }, bytes: [...payload] });
  const schedule = () => page.evaluate(() => new Promise<any>(resolve => {
    const request = indexedDB.open("offline-chess-collections-v1", 1);
    request.onsuccess = () => {
      const db = request.result, tx = db.transaction("meta", "readonly"), get = tx.objectStore("meta").get("schedule");
      tx.oncomplete = () => { db.close(); resolve(get.result); };
    };
  }));
  await workerMessage(page, { type: "suite:collection-check" });
  const first = await schedule();
  expect(first.failures).toBe(1);
  expect(first.next - first.checked).toBeGreaterThanOrEqual(60000);
  await workerMessage(page, { type: "suite:collection-foreground" });
  expect(await schedule()).toEqual(first);
  await workerMessage(page, { type: "suite:collection-check" });
  await workerMessage(page, { type: "suite:collection-check" });
  const capped = await schedule();
  expect(capped.failures).toBe(3);
  expect(capped.next - capped.checked).toBeGreaterThanOrEqual(86400000);
  expect((await workerMessage(page, { type: "suite:collection-status" })).state).toBe("available");
  expect(await gets(page)).toBe(1);
  await page.getByRole("button", { name: "Recheck resources", exact: true }).click();
  await combined(page, "Error");
  await workerMessage(page, { type: "fixture:latest", descriptor: release, bytes: [...payload] });
  await page.getByRole("button", { name: "Check for collection updates", exact: true }).click();
  await combined(page, "Ready");
  expect(await gets(page)).toBe(1);
});

test("download preflight reclaims only owned orphan staging, not unknown entries", async ({ page, context }) => {
  await fixture(context); await open(page);
  await page.evaluate(() => new Promise<void>(resolve => {
    const request = indexedDB.open("offline-chess-collections-v1", 1);
    request.onsuccess = () => {
      const db = request.result, tx = db.transaction("chunks", "readwrite"), store = tx.objectStore("chunks");
      store.put(new Blob(["orphan"]), `${"f".repeat(64)}:0`);
      store.put(new Blob(["unrecognized; preserve"]), "unknown-owner");
      tx.oncomplete = () => { db.close(); resolve(); };
    };
  }));
  await install(page);
  const keys = await page.evaluate(() => new Promise(resolve => {
    const request = indexedDB.open("offline-chess-collections-v1", 1);
    request.onsuccess = () => {
      const db = request.result, tx = db.transaction("chunks", "readonly"), get = tx.objectStore("chunks").getAllKeys();
      tx.oncomplete = () => { db.close(); resolve(get.result); };
    };
  }));
  expect(keys).not.toContain(`${"f".repeat(64)}:0`);
  expect(keys).toContain("unknown-owner");
  expect(keys).toContain(`${digest}:0`);
});
