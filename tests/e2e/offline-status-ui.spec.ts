import { expect, test } from "@playwright/test";

test("Tools alone are Not ready in both headlines and Advanced starts collapsed", async ({ page }) => {
  await page.goto("/");
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  const opener = page.getByRole("button", { name: "Offline status: Not ready", exact: true });
  await opener.click();
  await expect(page.getByRole("status", { name: "Combined offline readiness" })).toHaveText("Not ready");
  await expect(page.getByText("Tools: usable offline.", { exact: true })).toBeVisible();
  await expect(page.getByText("Advanced", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Check for collection updates", exact: true })).toBeHidden();
});

for (const theme of ["light", "dark"]) {
  test(`${theme} inline help and Advanced fit 320px and reopen collapsed`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.addInitScript(theme => localStorage.setItem("offline-chess.theme.v1", theme), theme);
    await page.goto("/");
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    const opener = page.getByRole("button", { name: "Offline status: Not ready", exact: true });
    await opener.click();
    const help = page.getByRole("button", { name: "About Recheck resources", exact: true });
    await help.focus(); await page.keyboard.press("Space");
    await expect(help).toBeFocused();
    await expect(help).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByText(/Checks local stored resources only/)).toBeVisible();
    await page.getByText("Advanced", { exact: true }).click();
    const checkHelp = page.getByRole("button", { name: "About Check for collection updates", exact: true });
    await checkHelp.click();
    await expect(checkHelp).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByText(/estimates are not free disk space/)).toBeVisible();
    for (const control of await page.getByRole("dialog").getByRole("button").all()) {
      if (!await control.isVisible()) continue;
      const bounds = await control.boundingBox();
      expect(bounds!.width).toBeGreaterThanOrEqual(44);
      expect(bounds!.height).toBeGreaterThanOrEqual(44);
    }
    for (const key of ["Tab", "Shift+Tab"]) {
      for (let step = 0; step < 15; step++) {
        await page.keyboard.press(key);
        expect(await page.getByRole("dialog").evaluate(el => el.contains(document.activeElement))).toBe(true);
      }
    }
    const contrast = await page.getByRole("status", { name: "Combined offline readiness" }).evaluate(el => {
      const rgb = (value: string) => value.match(/\d+/g)!.slice(0, 3).map(Number).map(v => {
        const channel = v / 255;
        return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
      });
      const luminance = (value: string) => rgb(value).reduce((sum, channel, i) => sum + channel * [.2126, .7152, .0722][i], 0);
      const foreground = luminance(getComputedStyle(el).color);
      const background = luminance(getComputedStyle(el.closest("dialog")!).backgroundColor);
      return (Math.max(foreground, background) + .05) / (Math.min(foreground, background) + .05);
    });
    expect(contrast).toBeGreaterThanOrEqual(4.5);
    expect(await page.getByRole("dialog").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.keyboard.press("Escape");
    await expect(opener).toBeFocused();
    await opener.click();
    await expect(checkHelp).toBeHidden();
  });
}
