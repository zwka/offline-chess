import type { Page } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";

// Chromium does not consistently route same-URL update() script checks through
// Playwright's network fixture. A distinct script URL makes replacement bytes
// deterministic. Every tab must keep subsequent registrations on that URL;
// otherwise a late Tool registration can replace the candidate with /sw.js.
export async function installWorkerUpdateFixture(page: Page) {
  await page.context().addInitScript(() => {
    if (!navigator.serviceWorker) return;
    const register = navigator.serviceWorker.register.bind(navigator.serviceWorker);
    navigator.serviceWorker.register = async (url, options) => {
      const chosen = localStorage.getItem("fixture-worker-url");
      if (chosen) {
        const registration = await navigator.serviceWorker.getRegistration();
        const target = new URL(chosen, location.origin).href;
        if (registration && [registration.installing, registration.waiting, registration.active]
          .some(worker => worker?.scriptURL === target)) return registration;
      }
      // Do not recheck an already installed fixture URL: Chromium can bypass
      // routing on that check and substitute the real server's original bytes.
      return register(chosen || url, options);
    };
  });
}
export async function replaceFixtureWorker(page: Page, identity: string) {
  // Capture the routed candidate through an ordinary page fetch, then serve
  // immutable bytes from the local fixture server. Native same-URL worker
  // checks can bypass Playwright routing; they cannot substitute this file.
  const body = await page.evaluate(async identity => {
    const response = await fetch(`/sw.js?capture=${encodeURIComponent(identity)}`, { cache: "no-store" });
    if (!response.ok) throw new Error("Could not capture the candidate worker fixture.");
    return response.text();
  }, identity);
  const name = `test-worker-${randomUUID()}.js`;
  await writeFile(new URL(`../../dist/${name}`, import.meta.url), body);
  await page.evaluate(async url => {
    localStorage.setItem("fixture-worker-url", url);
    await navigator.serviceWorker.register(url, { scope: "/" });
  }, `/${name}?fixture=${encodeURIComponent(identity)}`);
}
