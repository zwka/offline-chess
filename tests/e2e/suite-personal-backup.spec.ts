import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

async function exportBackup(page: Page) {
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export Suite personal backup", exact: true }).click();
  return await readFile((await (await download).path())!, "utf8");
}
async function previewBackup(page: Page, text: string) {
  await page.getByLabel("Choose Suite personal backup").setInputFiles({ name: "suite.json", mimeType: "application/json", buffer: Buffer.from(text) });
  await expect(page.getByRole("status")).toContainText("Preview ready");
}

test("empty Suite export is a private local archive with all Tools and no public caches", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Offline status: Not ready", exact: true }).click();
  await page.getByText("Advanced", { exact: true }).click();
  await page.getByRole("link", { name: "Export / restore Suite personal backup", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export Suite personal backup", exact: true }).click();
  const file = await download;
  const archive = JSON.parse(await readFile((await file.path())!, "utf8"));
  expect(archive.kind).toBe("offline-chess-personal-backup");
  expect(Object.keys(archive.sections).sort()).toEqual(["blind", "generator", "reader", "recovery", "shared", "trainer"]);
  expect(JSON.stringify(archive)).not.toMatch(/puzzle-index.generated|offline-chess-suite-v1|consent|woodpecker-demo-seeded/);
  await expect(page.getByRole("status")).toContainText("does not prove you saved");
});

test("export refuses a live Tool tab rather than omit its uncheckpointed work", async ({ page, context }) => {
  const tool = await context.newPage();
  await tool.goto("/blind-chess/");
  await expect(tool.getByRole("button", { name: /Square Colors/ })).toBeVisible();
  await page.goto("/personal-backup.html");
  await page.getByRole("button", { name: "Export Suite personal backup", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Close other Suite tabs");
  await tool.close();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export Suite personal backup", exact: true }).click();
  await download;
});

test("Reader original bytes and generated output survive merge; repeated restore is idempotent", async ({ page }) => {
  const pgn = '[Event "Private study"]\n[White "Ada"]\n[Black "Boris"]\n[Result "*"]\n\n1. e4 e5 (1... c5 2. Nf3) *\n';
  await page.goto("/personal-backup.html");
  const empty = await exportBackup(page);
  await page.goto("/pgn-reader/");
  await expect(page.getByRole("heading", { name: "Library", exact: true })).toBeVisible();
  await page.getByLabel("Choose PGN source").setInputFiles({ name: "private.pgn", mimeType: "application/x-chess-pgn", buffer: Buffer.from(pgn) });
  await page.getByRole("button", { name: "Game 1, Ada versus Boris" }).click();
  await page.getByRole("button", { name: "Forward", exact: true }).click();
  await page.getByRole("link", { name: "Offline Chess", exact: true }).click();
  await page.goto("/woodpecker-generator/");
  await page.getByLabel("Puzzles", { exact: true }).fill("1");
  await page.getByRole("button", { name: "Generate puzzle set" }).click();
  await expect(page.getByRole("button", { name: "Export JSON" })).toBeVisible();
  await page.getByRole("link", { name: "Offline Chess", exact: true }).click();
  await expect(page).toHaveURL(new URL("/", page.url()).href);
  await page.goto("/personal-backup.html");
  const backup = await exportBackup(page);
  const original = JSON.parse(backup);
  expect(original.sections.reader.database.library.values[0].sources[0].sourceBytes.$bytes).toBe(Buffer.from(pgn).toString("base64"));
  expect(JSON.parse(original.sections.generator.local["offline-chess.generator.activity.v1"]).activity.generatedSet.puzzles).toHaveLength(1);
  await previewBackup(page, empty);
  await page.getByLabel("Restore mode").selectOption("replace");
  await page.getByRole("button", { name: "Review replacement confirmation" }).click();
  await page.getByRole("button", { name: "Replace selected personal data", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Selected personal sections restored");
  await previewBackup(page, backup);
  await page.getByRole("button", { name: "Apply merge restore", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Selected personal sections restored");
  await previewBackup(page, backup);
  await page.getByRole("button", { name: "Apply merge restore", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Selected personal sections restored");
  const again = JSON.parse(await exportBackup(page));
  expect(again.sections).toEqual(original.sections);
});

test("same-ID active Trainer Run conflict retains both Runs on separate Puzzle Sets", async ({ page }) => {
  await page.goto("/woodpecker-trainer/");
  await page.getByRole("button", { name: "Start new Run" }).click();
  await expect(page.getByText("Puzzle 01")).toBeVisible();
  await page.getByRole("link", { name: "Offline Chess", exact: true }).click();
  await expect(page).toHaveURL(new URL("/", page.url()).href);
  await page.goto("/personal-backup.html");
  const backup = await exportBackup(page);
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("offline-woodpecker-trainer", 1);
      request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("runs", "readwrite");
      const store = tx.objectStore("runs");
      const request = store.getAll();
      request.onsuccess = () => store.put({ ...request.result[0], activeTimeMs: (request.result[0].activeTimeMs || 0) + 9000 });
      tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await previewBackup(page, backup);
  await page.getByRole("button", { name: "Apply merge restore", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Selected personal sections restored");
  const restored = JSON.parse(await exportBackup(page));
  const runs = restored.sections.trainer.database.runs.values;
  expect(runs).toHaveLength(2);
  expect(new Set(runs.map((run: any) => run.setId)).size).toBe(2);
  expect(runs.map((run: any) => run.activeTimeMs).sort((a: number, b: number) => a - b)[1] -
    runs.map((run: any) => run.activeTimeMs).sort((a: number, b: number) => a - b)[0]).toBe(9000);
  await previewBackup(page, backup);
  await page.getByRole("button", { name: "Apply merge restore", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Selected personal sections restored");
  expect(JSON.parse(await exportBackup(page)).sections).toEqual(restored.sections);
  // The restored Run may have acquired new work since the last restore.
  await page.evaluate(async () => {
    const module = await import("/suite-data.js");
    await module.withPersonalAccess(async () => {
      const before = await module.readPersonalSections(), after = structuredClone(before);
      const imported = after.trainer.database.runs.values.find((run: any) => run.setId !== "demo-warmup");
      imported.activeTimeMs += 7000;
      await module.commitPersonalSections(before, after, ["trainer"]);
    });
  });
  await previewBackup(page, backup);
  await page.getByRole("button", { name: "Apply merge restore", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Selected personal sections restored");
  const nested = JSON.parse(await exportBackup(page));
  expect(nested.sections.trainer.database.runs.values).toHaveLength(3);
  expect(new Set(nested.sections.trainer.database.runs.values.map((run: any) => run.setId)).size).toBe(3);
  await previewBackup(page, backup);
  await page.getByRole("button", { name: "Apply merge restore", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Selected personal sections restored");
  expect(JSON.parse(await exportBackup(page)).sections).toEqual(nested.sections);
});

test("replacement needs its separate confirmation and empty selected sections do not erase other Tools", async ({ page }) => {
  await page.goto("/personal-backup.html");
  const empty = await exportBackup(page);
  await page.evaluate(() => localStorage.setItem("offline-chess.theme.v1", "light"));
  await previewBackup(page, empty);
  for (const tool of ["reader", "generator", "blind", "trainer"]) await page.getByRole("checkbox", { name: tool, exact: true }).uncheck();
  await page.getByLabel("Restore mode").selectOption("replace");
  await expect(page.getByRole("status")).toContainText("Preview ready");
  await page.getByRole("button", { name: "Review replacement confirmation" }).click();
  await expect(page.getByRole("dialog", { name: "Replace selected personal data?" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel replacement" }).click();
  expect(await page.evaluate(() => localStorage.getItem("offline-chess.theme.v1"))).toBe("light");
  await page.getByRole("button", { name: "Review replacement confirmation" }).click();
  await page.getByRole("button", { name: "Replace selected personal data", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Selected personal sections restored");
  expect(await page.evaluate(() => localStorage.getItem("offline-chess.theme.v1"))).toBeNull();
});

test("corrupt archive fails before any personal write", async ({ page }) => {
  await page.goto("/personal-backup.html");
  const backup = JSON.parse(await exportBackup(page));
  backup.sections.shared.local["offline-chess.theme.v1"] = "light";
  await page.getByLabel("Choose Suite personal backup").setInputFiles({ name: "corrupt.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(backup)) });
  await expect(page.getByRole("status")).toContainText("integrity check failed");
  expect(await page.evaluate(() => localStorage.getItem("offline-chess.theme.v1"))).toBeNull();
  await expect(page.getByRole("button", { name: "Apply merge restore" })).toHaveCount(0);
});

for (const boundary of ["reader", "generator", "blind", "trainer", "shared"]) {
  test(`interrupted replacement after ${boundary} recovers the exact pre-restore personal state`, async ({ page, context }) => {
    const { readFileSync } = await import("node:fs");
    const source = readFileSync(new URL("../../public/suite-data.js", import.meta.url), "utf8");
    await context.route("**/suite-data.js", route => route.fulfill({
      contentType: "application/javascript",
      body: source.replace("await applySections(after, selected);", `for (const tool of selected) {
        await writeSection(tool, after[tool]);
        if (tool === "${boundary}") { window.__restoreBoundary = true; await new Promise(() => {}); }
      } await recoveryRecord("alternatives", after.recovery);`),
    }));
    await page.goto("/personal-backup.html");
    const empty = await exportBackup(page);
    await page.evaluate(() => {
      localStorage.setItem("offline-chess.theme.v1", "light");
      localStorage.setItem("offline-blind-chess.attempts.v1", JSON.stringify([{
        id: "11111111-1111-4111-8111-111111111111", completedAt: "2026-12-26T12:00:00.000Z",
        training: "knight", score: 2, answered: 3, accuracy: 67,
      }]));
    });
    const before = JSON.parse(await exportBackup(page));
    await previewBackup(page, empty);
    await page.getByLabel("Restore mode").selectOption("replace");
    await page.getByRole("button", { name: "Review replacement confirmation" }).click();
    await page.getByRole("button", { name: "Replace selected personal data", exact: true }).click();
    await page.waitForFunction(() => (window as any).__restoreBoundary === true);
    await page.reload();
    const recovered = JSON.parse(await exportBackup(page));
    expect(recovered.sections).toEqual(before.sections);
  });
}

test("retained Handoff activation imports content explicitly without consuming transport or creating a Run", async ({ page }) => {
  await page.goto("/personal-backup.html");
  await exportBackup(page);
  const set = await (await page.request.get("/woodpecker-trainer/demo-set.json")).json();
  await page.evaluate(async set => {
    const data = await import("/suite-data.js");
    const validation = await import("/suite-validation.js");
    set.contentHash = await validation.computePuzzleSetHash(set);
    await data.withPersonalAccess(async () => {
      const before = await data.readPersonalSections(), after = structuredClone(before);
      after.generator.database.inbox = { keys: ["pending"], values: [{ id: "pending", set, queuedAt: "2026-12-26T12:00:00Z" }] };
      await data.commitPersonalSections(before, after, ["generator"]);
    });
  }, set);
  const backup = await exportBackup(page);
  await page.evaluate(async () => {
    const data = await import("/suite-data.js");
    await data.withPersonalAccess(async () => {
      const before = await data.readPersonalSections(), after = structuredClone(before);
      after.generator.database.inbox = { keys: [], values: [] };
      await data.commitPersonalSections(before, after, ["generator"]);
    });
  });
  await previewBackup(page, backup);
  await page.getByRole("button", { name: "Apply merge restore", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Selected personal sections restored");
  const retained = JSON.parse(await exportBackup(page));
  expect(retained.sections.generator.database.inbox.values).toEqual([]);
  expect(retained.sections.trainer.database.runs.values).toEqual([]);
  await page.getByRole("button", { name: "Recover Handoff in Trainer" }).click();
  await expect(page.getByRole("dialog")).toContainText("No Run will be created");
  await page.getByRole("button", { name: "Keep current activity" }).click();
  expect(JSON.parse(await exportBackup(page)).sections).toEqual(retained.sections);
  // An unrelated native Handoff may already be waiting. Recovery must not
  // consume it merely by opening Trainer after the explicit content import.
  await page.evaluate(async set => {
    const data = await import("/suite-data.js");
    await data.withPersonalAccess(async () => {
      const before = await data.readPersonalSections(), after = structuredClone(before);
      const validation = await import("/suite-validation.js");
      set.contentHash = await validation.computePuzzleSetHash(set);
      after.generator.database.inbox = { keys: ["pending"], values: [{ id: "pending", set, queuedAt: "2026-12-27T12:00:00Z" }] };
      await data.commitPersonalSections(before, after, ["generator"]);
    });
  }, set);
  const pending = JSON.parse(await exportBackup(page)).sections.generator.database.inbox;
  await page.getByRole("button", { name: "Recover Handoff in Trainer" }).click();
  await page.getByRole("button", { name: "Activate this alternative" }).click();
  await expect(page).toHaveURL(/woodpecker-trainer\/\?recovered=1$/);
  await expect(page.getByRole("button", { name: "Start new Run" })).toBeVisible();
  await page.getByRole("link", { name: "Offline Chess", exact: true }).click();
  await expect(page).toHaveURL(new URL("/", page.url()).href);
  await page.goto("/personal-backup.html");
  const recovered = JSON.parse(await exportBackup(page));
  expect(recovered.sections.trainer.database.runs.values).toEqual([]);
  expect(recovered.sections.generator.database.inbox).toEqual(pending);
  expect(recovered.sections.trainer.database["puzzle-sets"].values[0].set.puzzles).toEqual(set.puzzles);
});

test("retained solution activation preserves normal study and rechecks solution gating", async ({ page }) => {
  await page.goto("/woodpecker-trainer/");
  await page.getByRole("button", { name: "Start new Run" }).click();
  await page.getByRole("button", { name: "Show solution" }).click();
  await page.getByRole("button", { name: "Study solution", exact: true }).click();
  await expect(page).toHaveURL(/solution=1/);
  await page.getByRole("link", { name: "Offline Chess", exact: true }).click();
  await expect(page).toHaveURL(new URL("/", page.url()).href);
  await page.goto("/personal-backup.html");
  const backup = await exportBackup(page);
  await page.evaluate(() => localStorage.removeItem("offline-chess.reader.solution-study.v1"));
  await previewBackup(page, backup);
  await page.getByRole("button", { name: "Apply merge restore", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Selected personal sections restored");
  expect(await page.evaluate(() => localStorage.getItem("offline-chess.reader.solution-study.v1"))).toBeNull();
  const before = JSON.parse(await exportBackup(page));
  await page.getByRole("button", { name: "Open retained Puzzle Solution Study" }).click();
  await page.getByRole("button", { name: "Activate this alternative" }).click();
  await expect(page).toHaveURL(/pgn-reader\/\?solution=1/);
  await expect(page.locator(".move-caption")).toHaveText("start position");
  await page.getByRole("link", { name: "Offline Chess", exact: true }).click();
  await expect(page).toHaveURL(new URL("/", page.url()).href);
  await page.goto("/personal-backup.html");
  const after = JSON.parse(await exportBackup(page));
  expect(after.sections.trainer).toEqual(before.sections.trainer);
  expect(after.sections.reader.local["offline-chess.reader.normal-study.v1"]).toEqual(before.sections.reader.local["offline-chess.reader.normal-study.v1"]);
  // A retry re-locks this solution; old retained context is not authorization.
  await page.evaluate(async () => {
    const data = await import("/suite-data.js");
    await data.withPersonalAccess(async () => {
      const before = await data.readPersonalSections(), after = structuredClone(before);
      const run = after.trainer.database.runs.values[0];
      run.currentPuzzle = { kind: "playing", moveIndex: 0, hadError: true };
      run.results[0].solutionRevealed = false;
      await data.commitPersonalSections(before, after, ["trainer"]);
    });
  });
  await page.getByRole("button", { name: "Open retained Puzzle Solution Study" }).click();
  await page.getByRole("button", { name: "Activate this alternative" }).click();
  await expect(page.getByRole("status")).toContainText("Solve the Puzzle or explicitly reveal");
  await expect(page).toHaveURL(/personal-backup.html$/);
});

for (const failure of ["reader-read", "journal-write", "unknown-quota", "local-write"]) {
  test(`personal ${failure} fails explicitly without partial mutation`, async ({ page, context }) => {
    const source = await readFile(new URL("../../public/suite-data.js", import.meta.url), "utf8");
    const injected = failure === "reader-read" ? source.replace("const descriptor = DATABASES[tool];", 'if (tool === "reader" && window.__failPersonal) throw new Error("fixture read unavailable"); const descriptor = DATABASES[tool];')
      : failure === "journal-write" ? source.replace('const db = await openDatabase({ name: PERSONAL_DB', 'if (key === "journal" && value && window.__failPersonal) throw new DOMException("fixture journal quota", "QuotaExceededError"); const db = await openDatabase({ name: PERSONAL_DB')
      : failure === "local-write" ? source.replace('else localStorage.setItem(key, value);', 'else { if (window.__failPersonal) { window.__failPersonal = false; throw new DOMException("fixture local quota", "QuotaExceededError"); } localStorage.setItem(key, value); }')
      : source;
    await context.route("**/suite-data.js", route => route.fulfill({ contentType: "application/javascript", body: injected }));
    await page.goto("/personal-backup.html");
    const backup = await exportBackup(page);
    await page.evaluate(() => localStorage.setItem("offline-chess.theme.v1", "light"));
    const before = JSON.parse(await exportBackup(page));
    if (failure !== "reader-read") {
      await previewBackup(page, backup);
      await page.getByLabel("Restore mode").selectOption("replace");
      await page.getByRole("button", { name: "Review replacement confirmation" }).click();
    }
    await page.evaluate(failure => {
      (window as any).__failPersonal = true;
      if (failure === "unknown-quota") Object.defineProperty(navigator.storage, "estimate", { value: async () => ({}) });
      if (failure === "local-write") {
        // Ensure a selected local write, not only removals, is exercised.
        localStorage.setItem("offline-chess.theme.v1", "dark");
      }
    }, failure);
    if (failure === "local-write") {
      // Rebuild preview after this intentional concurrent edit.
      await page.getByRole("button", { name: "Cancel replacement" }).click();
      await page.getByRole("button", { name: "Cancel restore" }).click();
      await page.evaluate(() => { (window as any).__failPersonal = false; });
      // A shared-only incoming nonempty preference triggers setItem.
      const incoming = before;
      incoming.sections.shared.local["offline-chess.theme.v1"] = "light";
      await page.evaluate(async incoming => {
        const backup = await import("/suite-backup.js");
        const data = await import("/suite-data.js");
        const current = await data.readPersonalSections(), after = structuredClone(current);
        after.shared.local["offline-chess.theme.v1"] = "light";
        (window as any).__failPersonal = true;
        try { await data.withPersonalAccess(() => data.commitPersonalSections(current, after, ["shared"])); }
        catch (error) { document.querySelector("[data-backup-status]")!.textContent = (error as Error).message; }
      }, incoming);
      await expect(page.getByRole("status")).toContainText("rolled back");
      expect(await page.evaluate(() => localStorage.getItem("offline-chess.theme.v1"))).toBe("dark");
    } else {
      await page.getByRole("button", { name: failure === "reader-read" ? "Export Suite personal backup" : "Replace selected personal data", exact: true }).click();
      await expect(page.getByRole("status")).toContainText(failure === "reader-read" ? "reader backup failed" : failure === "journal-write" ? "journal quota" : "unknown storage headroom");
      expect(await page.evaluate(() => localStorage.getItem("offline-chess.theme.v1"))).toBe("light");
    }
  });
}

test("committed journal interruption finishes the verified post-restore state", async ({ page, context }) => {
  const source = await readFile(new URL("../../public/suite-data.js", import.meta.url), "utf8");
  await context.route("**/suite-data.js", route => route.fulfill({ contentType: "application/javascript",
    body: source.replace('await recoveryRecord("journal", { ...journal, phase: "committed" });',
      'await recoveryRecord("journal", { ...journal, phase: "committed" }); window.__committed = true; await new Promise(() => {});') }));
  await page.goto("/personal-backup.html");
  const empty = await exportBackup(page);
  await page.evaluate(() => localStorage.setItem("offline-chess.theme.v1", "light"));
  await previewBackup(page, empty);
  await page.getByLabel("Restore mode").selectOption("replace");
  await page.getByRole("button", { name: "Review replacement confirmation" }).click();
  await page.getByRole("button", { name: "Replace selected personal data", exact: true }).click();
  await page.waitForFunction(() => (window as any).__committed);
  await page.reload();
  expect(JSON.parse(await exportBackup(page)).sections).toEqual(JSON.parse(empty).sections);
});

test("explicit coordinated export checkpoints live Tools and leaves clocks paused", async ({ page, context }) => {
  const tool = await context.newPage();
  await tool.clock.install({ time: new Date("2026-12-26T12:00:00Z") });
  await tool.clock.pauseAt(new Date("2026-12-26T12:00:01Z"));
  await tool.goto("/blind-chess/");
  await tool.getByRole("button", { name: /Square Colors/ }).click();
  await tool.getByRole("button", { name: "Start", exact: true }).click();
  await tool.getByRole("button", { name: "Dark", exact: true }).click();
  await tool.clock.runFor(12345);
  await page.goto("/personal-backup.html");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Pause open Tools and export backup" }).click();
  const archive = JSON.parse(await readFile((await (await download).path())!, "utf8"));
  const activity = JSON.parse(archive.sections.blind.local["offline-blind-chess.activity.v1"]);
  expect(activity.activity.kind).toBe("paused");
  expect(activity.activity.remainingMs).toBe(47655);
  await expect(tool.getByRole("heading", { name: "Tool paused for personal backup" })).toBeVisible();
  await tool.clock.runFor(86400000);
  await tool.getByRole("link", { name: "Return to Tool" }).click();
  await expect(tool.getByRole("region", { name: "Saved activity" })).toContainText("47.7 seconds");
});

for (const [drill, region, answer] of [
  ["Square Colors", "Square color question", "Dark"],
  ["Same Color", "Same color question", "Same"],
  ["Coordinates", "Coordinates question", "Select square a8"],
  ["Diagonals", "Diagonals question", "Different"],
  ["Quadrant", "Quadrant question", "Quadrant 1"],
  ["Knight", "Knight move question", "Yes"],
]) {
  test(`${drill} backup restores exact paused activity without starting or changing history`, async ({ page }) => {
    await page.clock.install({ time: new Date("2026-12-26T12:00:00Z") });
    await page.clock.pauseAt(new Date("2026-12-26T12:00:01Z"));
    await page.goto("/blind-chess/");
    await page.getByRole("button", { name: new RegExp(drill) }).click();
    await page.getByRole("button", { name: "Start", exact: true }).click();
    await page.getByRole("button", { name: answer, exact: true }).click();
    await page.clock.runFor(12345);
    const question = await page.getByRole("region", { name: region }).textContent();
    await page.getByRole("link", { name: "Offline Chess", exact: true }).click();
    await expect(page).toHaveURL(new URL("/", page.url()).href);
    await page.goto("/personal-backup.html");
    const backup = await exportBackup(page);
    const original = JSON.parse(backup);
    await page.evaluate(() => localStorage.removeItem("offline-blind-chess.activity.v1"));
    await previewBackup(page, backup);
    await page.getByRole("button", { name: "Apply merge restore", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("Selected personal sections restored");
    await page.clock.runFor(86400000);
    const restored = JSON.parse(await exportBackup(page));
    expect(restored.sections.blind).toEqual(original.sections.blind);
    await page.goto("/blind-chess/");
    await expect(page.getByRole("region", { name: "Saved activity" })).toContainText("47.7 seconds");
    await page.getByRole("button", { name: "Resume", exact: true }).click();
    await expect(page.getByRole("region", { name: region })).toHaveText(question!);
  });
}

test("Attempt conflicts relink finished activities and nested alternatives idempotently", async ({ page }) => {
  await page.goto("/personal-backup.html");
  await page.evaluate(() => {
    const attempt = { id: "11111111-1111-4111-8111-111111111111", training: "knight", completedAt: "2026-12-26T12:00:00.000Z", score: 2, answered: 3, accuracy: 67 };
    localStorage.setItem("offline-blind-chess.attempts.v1", JSON.stringify([attempt]));
    localStorage.setItem("offline-blind-chess.activity.v1", JSON.stringify({ version: 1, activity: { kind: "finished", attempt } }));
  });
  const backup = await exportBackup(page);
  await page.evaluate(() => {
    const attempts = JSON.parse(localStorage.getItem("offline-blind-chess.attempts.v1")!);
    attempts[0].score = 3; attempts[0].accuracy = 100;
    localStorage.setItem("offline-blind-chess.attempts.v1", JSON.stringify(attempts));
    localStorage.setItem("offline-blind-chess.activity.v1", JSON.stringify({ version: 1, activity: { kind: "finished", attempt: attempts[0] } }));
  });
  await previewBackup(page, backup);
  await page.getByRole("button", { name: "Apply merge restore", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Selected personal sections restored");
  const merged = JSON.parse(await exportBackup(page));
  const attempts = JSON.parse(merged.sections.blind.local["offline-blind-chess.attempts.v1"]);
  expect(attempts).toHaveLength(2);
  const alternative = merged.sections.recovery.alternatives.find((item: any) => item.tool === "blind");
  expect(JSON.parse(alternative.value).activity.attempt).toEqual(attempts[1]);
  await previewBackup(page, JSON.stringify(merged));
  await page.getByRole("button", { name: "Apply merge restore", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Selected personal sections restored");
  expect(JSON.parse(await exportBackup(page)).sections).toEqual(merged.sections);
  await page.getByRole("button", { name: "Activate retained alternative" }).click();
  await page.getByRole("button", { name: "Activate this alternative" }).click();
  await expect(page.getByRole("status")).toContainText("Retained alternative activated");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("offline-blind-chess.activity.v1")!).activity.attempt.id)).toBe(attempts[1].id);
});

for (const invalid of ["newer", "oversized", "unsafe", "missing-section"]) {
  test(`${invalid} archive handling cannot erase unselected personal data`, async ({ page }) => {
    await page.goto("/personal-backup.html");
    const text = await exportBackup(page);
    await page.evaluate(() => localStorage.setItem("offline-chess.theme.v1", "light"));
    if (invalid === "oversized") {
      const message = await page.evaluate(async () => {
        const backup = await import("/suite-backup.js");
        try { await backup.parseArchive({ size: 101 * 1024 ** 2, text: () => { throw new Error("must not read"); } }); }
        catch (error) { return (error as Error).message; }
      });
      expect(message).toContain("100 MiB");
    } else {
      const archive = JSON.parse(text);
      if (invalid === "newer") archive.schemaVersion = 99;
      if (invalid === "unsafe") archive.sections.shared.local = JSON.parse('{"__proto__":"x"}');
      if (invalid === "missing-section") {
        delete archive.sections.shared; delete archive.integrity.shared;
      }
      await page.getByLabel("Choose Suite personal backup").setInputFiles({ name: "case.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(archive)) });
      if (invalid === "missing-section") {
        await expect(page.getByRole("status")).toContainText("Preview ready");
        await expect(page.getByRole("checkbox", { name: "shared", exact: true })).toHaveCount(0);
        await page.getByLabel("Restore mode").selectOption("replace");
        await page.getByRole("button", { name: "Review replacement confirmation" }).click();
        await page.getByRole("button", { name: "Replace selected personal data", exact: true }).click();
        await expect(page.getByRole("status")).toContainText("Selected personal sections restored");
      } else await expect(page.getByRole("status")).toContainText(invalid === "newer" ? "Unsupported or newer" : "integrity check failed");
    }
    expect(await page.evaluate(() => localStorage.getItem("offline-chess.theme.v1"))).toBe("light");
  });
}

test("Reader metadata conflicts retain same-name versions and remap deep-study alternatives", async ({ page }) => {
  await page.goto("/pgn-reader/");
  await page.getByLabel("Choose PGN source").setInputFiles({ name: "private.pgn", mimeType: "application/x-chess-pgn",
    buffer: Buffer.from('[White "Ada"]\n[Black "Boris"]\n\n1. e4 e5 (1... c5 2. Nc3) 2. Nf3 *') });
  await page.getByRole("button", { name: "Game 1, Ada versus Boris" }).click();
  await page.locator(".mv").filter({ hasText: "Nc3" }).click();
  await page.getByRole("button", { name: "Flip", exact: true }).click();
  await page.getByRole("link", { name: "Offline Chess", exact: true }).click();
  await expect(page).toHaveURL(new URL("/", page.url()).href);
  await page.goto("/personal-backup.html");
  const backup = await exportBackup(page);
  await page.evaluate(async () => {
    const data = await import("/suite-data.js");
    await data.withPersonalAccess(async () => {
      const before = await data.readPersonalSections(), after = structuredClone(before);
      after.reader.database.library.values[0].sources[0].games[0].record.event = "Local metadata version";
      const key = "offline-chess.reader.normal-study.v1";
      const study = JSON.parse(after.reader.local[key]); study.position.flipped = !study.position.flipped;
      after.reader.local[key] = JSON.stringify(study);
      await data.commitPersonalSections(before, after, ["reader"]);
    });
  });
  const local = JSON.parse(await exportBackup(page));
  await previewBackup(page, backup);
  await page.getByRole("button", { name: "Apply merge restore", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Selected personal sections restored");
  const merged = JSON.parse(await exportBackup(page));
  const sources = merged.sections.reader.database.library.values[0].sources;
  expect(sources).toHaveLength(2);
  expect(sources[0]).toEqual(local.sections.reader.database.library.values[0].sources[0]);
  expect(sources[0].sourceBytes).toEqual(sources[1].sourceBytes);
  const alternative = merged.sections.recovery.alternatives.find((item: any) => item.key === "offline-chess.reader.normal-study.v1");
  const study = JSON.parse(alternative.value);
  expect(study.sourceId).toBe(sources[1].source.id);
  expect(study.gameId).toBe(sources[1].games[0].record.id);
  await previewBackup(page, backup);
  await page.getByRole("button", { name: "Apply merge restore", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Selected personal sections restored");
  expect(JSON.parse(await exportBackup(page)).sections).toEqual(merged.sections);
  await page.getByRole("button", { name: "Activate retained alternative" }).click();
  await page.getByRole("button", { name: "Activate this alternative" }).click();
  await expect(page.getByRole("status")).toContainText("Retained alternative activated");
  await page.goto("/pgn-reader/");
  await expect(page.getByRole("button", { name: /Select private.pgn · retained version/ })).toHaveCount(2);
  await page.getByRole("button", { name: "Resume", exact: true }).click();
  await expect(page.locator('[aria-current="step"]')).toContainText("Nc3");
});

test("checkpoint failure identifies the Tool and offers no incomplete download", async ({ page, context }) => {
  const tool = await context.newPage();
  await tool.goto("/blind-chess/");
  await expect(tool.getByRole("button", { name: /Square Colors/ })).toBeVisible();
  await tool.evaluate(() => window.addEventListener("offline-chess:before-navigate", event => event.preventDefault()));
  await page.goto("/personal-backup.html");
  let downloads = 0; page.on("download", () => downloads++);
  await page.getByRole("button", { name: "Pause open Tools and export backup" }).click();
  await expect(page.getByRole("status")).toContainText("/blind-chess/ checkpoint failed");
  expect(downloads).toBe(0);
  await expect(tool).toHaveURL(/blind-chess\/$/);
});

test("download creation failure preserves personal data and does not claim a saved file", async ({ page }) => {
  await page.goto("/personal-backup.html");
  await exportBackup(page);
  await page.evaluate(() => {
    localStorage.setItem("offline-chess.theme.v1", "light");
    URL.createObjectURL = () => { throw new Error("Browser download unavailable"); };
  });
  await page.getByRole("button", { name: "Export Suite personal backup", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Browser download unavailable");
  expect(await page.evaluate(() => localStorage.getItem("offline-chess.theme.v1"))).toBe("light");
});

test("unreadable shared Theme leaves backup controls usable and fails export specifically", async ({ page }) => {
  await page.addInitScript(() => {
    const read = Storage.prototype.getItem;
    Storage.prototype.getItem = function(key) {
      if (key === "offline-chess.theme.v1") throw new DOMException("fixture read denied", "SecurityError");
      return read.call(this, key);
    };
  });
  await page.goto("/personal-backup.html");
  const button = page.getByRole("button", { name: "Export Suite personal backup", exact: true });
  await expect(button).toBeEnabled();
  await button.click();
  await expect(page.getByRole("status")).toContainText("shared backup failed");
  await expect(button).toBeEnabled();
});

test("journal retirement failure after commit finishes rather than falsely reporting rollback", async ({ page, context }) => {
  const source = await readFile(new URL("../../public/suite-data.js", import.meta.url), "utf8");
  await context.route("**/suite-data.js", route => route.fulfill({ contentType: "application/javascript",
    body: source.replace('const db = await openDatabase({ name: PERSONAL_DB',
      'if (key === "journal" && remove && window.__failRetirement) { window.__failRetirement = false; throw new Error("fixture cleanup failure"); } const db = await openDatabase({ name: PERSONAL_DB') }));
  await page.goto("/personal-backup.html");
  const empty = await exportBackup(page);
  await page.evaluate(() => localStorage.setItem("offline-chess.theme.v1", "light"));
  await previewBackup(page, empty);
  await page.getByLabel("Restore mode").selectOption("replace");
  await page.getByRole("button", { name: "Review replacement confirmation" }).click();
  await page.evaluate(() => { (window as any).__failRetirement = true; });
  await page.getByRole("button", { name: "Replace selected personal data", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Selected personal sections restored");
  expect(JSON.parse(await exportBackup(page)).sections).toEqual(JSON.parse(empty).sections);
});

test("corrupt recovery journal blocks Tool entry without changing personal data", async ({ page }) => {
  await page.goto("/personal-backup.html");
  await exportBackup(page);
  await page.evaluate(async () => {
    localStorage.setItem("offline-chess.theme.v1", "light");
    const data = await import("/suite-data.js");
    await data.recoveryRecord("journal", { version: 1, phase: "prepared", selected: ["shared"],
      before: {}, after: {}, beforeDigest: "bad", afterDigest: "bad" });
  });
  await page.goto("/woodpecker-trainer/");
  await expect(page.getByRole("alert")).toContainText("recovery integrity failed");
  await expect(page.getByRole("button", { name: "Start new Run" })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("offline-chess.theme.v1"))).toBe("light");
});

test("a corrupt journal selection cannot expose a partially recovered cross-Tool state", async ({ page }) => {
  await page.goto("/personal-backup.html");
  await exportBackup(page);
  await page.evaluate(async () => {
    const data = await import("/suite-data.js"), backup = await import("/suite-backup.js");
    const before = await data.readPersonalSections(), after = structuredClone(before);
    after.shared.local["offline-chess.theme.v1"] = "light";
    await data.recoveryRecord("journal", { version: 1, phase: "committed", selected: ["reader"],
      before, after, beforeDigest: await backup.personalFingerprint(before), afterDigest: await backup.personalFingerprint(after) });
  });
  await page.goto("/woodpecker-trainer/");
  await expect(page.getByRole("alert")).toContainText("journal selection is inconsistent");
  expect(await page.evaluate(() => localStorage.getItem("offline-chess.theme.v1"))).toBeNull();
  await expect(page.getByRole("button", { name: "Start new Run" })).toHaveCount(0);
});

test("populated four-Tool archive round trip preserves content, time, history and gated context", async ({ page }) => {
  await page.goto("/personal-backup.html");
  const empty = await exportBackup(page);
  await page.goto("/pgn-reader/");
  await page.getByLabel("Choose PGN source").setInputFiles({ name: "round-trip.pgn", mimeType: "application/x-chess-pgn",
    buffer: Buffer.from('[White "Ada"]\n[Black "Boris"]\n\n1. e4 e5 (1... c5 2. Nc3) *') });
  await page.getByRole("button", { name: "Game 1, Ada versus Boris" }).click();
  await page.locator(".mv").filter({ hasText: "Nc3" }).click();
  await page.getByRole("link", { name: "Offline Chess", exact: true }).click();
  await expect(page).toHaveURL(new URL("/", page.url()).href);
  await page.goto("/woodpecker-generator/");
  await page.getByLabel("Puzzles", { exact: true }).fill("1");
  await page.getByRole("button", { name: "Generate puzzle set" }).click();
  await expect(page.getByRole("button", { name: "Export JSON" })).toBeVisible();
  await page.getByRole("link", { name: "Offline Chess", exact: true }).click();
  await expect(page).toHaveURL(new URL("/", page.url()).href);
  await page.goto("/woodpecker-trainer/");
  await page.getByRole("button", { name: "Start new Run" }).click();
  await page.getByRole("button", { name: "Show solution" }).click();
  await page.getByRole("button", { name: "Study solution", exact: true }).click();
  await expect(page).toHaveURL(/solution=1/);
  await page.getByRole("button", { name: "End", exact: true }).click();
  await page.getByRole("link", { name: "Offline Chess", exact: true }).click();
  await expect(page).toHaveURL(new URL("/", page.url()).href);
  await page.goto("/blind-chess/");
  await page.getByRole("button", { name: /Knight/ }).click();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.getByRole("button", { name: "Yes", exact: true }).click();
  await page.getByRole("link", { name: "Offline Chess", exact: true }).click();
  await expect(page).toHaveURL(new URL("/", page.url()).href);
  await page.goto("/personal-backup.html");
  await page.evaluate(() => {
    localStorage.setItem("offline-chess.theme.v1", "light");
    localStorage.setItem("offline-blind-chess.attempts.v1", JSON.stringify([{
      id: "11111111-1111-4111-8111-111111111111", training: "knight", completedAt: "2026-12-26T12:00:00.000Z", score: 2, answered: 3, accuracy: 67,
    }]));
  });
  const backup = await exportBackup(page), original = JSON.parse(backup);
  await previewBackup(page, empty);
  await page.getByLabel("Restore mode").selectOption("replace");
  await page.getByRole("button", { name: "Review replacement confirmation" }).click();
  await page.getByRole("button", { name: "Replace selected personal data", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Selected personal sections restored");
  await previewBackup(page, backup);
  await page.getByRole("button", { name: "Apply merge restore", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Selected personal sections restored");
  const restored = JSON.parse(await exportBackup(page));
  for (const tool of ["generator", "blind", "trainer", "shared"]) expect(restored.sections[tool]).toEqual(original.sections[tool]);
  expect(restored.sections.reader.database).toEqual(original.sections.reader.database);
  expect(restored.sections.reader.local["offline-chess.reader.normal-study.v1"]).toBe(original.sections.reader.local["offline-chess.reader.normal-study.v1"]);
  expect(restored.sections.reader.local["offline-chess.reader.solution-study.v1"]).toBeNull();
  expect(restored.sections.recovery.alternatives.find((item: any) => item.key === "offline-chess.reader.solution-study.v1").value).toBe(original.sections.reader.local["offline-chess.reader.solution-study.v1"]);
  await previewBackup(page, backup);
  await page.getByRole("button", { name: "Apply merge restore", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Selected personal sections restored");
  expect(JSON.parse(await exportBackup(page)).sections).toEqual(restored.sections);
});
