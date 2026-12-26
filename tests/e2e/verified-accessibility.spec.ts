import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

for (const theme of ["light", "dark"]) {
  test(`${theme} readiness and backup controls have keyboard focus, names and narrow-screen recovery`, async ({ page }) => {
    await page.addInitScript(theme => localStorage.setItem("offline-chess.theme.v1", theme), theme);
    await page.goto("/");
    const opener = page.getByRole("button", { name: "Offline status: Not ready", exact: true });
    await expect(opener).toBeVisible({ timeout: 30000 });
    await opener.focus(); await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Offline readiness", exact: true });
    await expect(dialog).toBeVisible();
    const bounds = await dialog.boundingBox();
    expect(bounds!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    for (let step = 0; step < 20; step++) {
      await page.keyboard.press("Tab");
      expect(await dialog.evaluate(element => element.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(opener).toBeFocused();
    await page.keyboard.press("Enter");
    await page.getByText("Advanced", { exact: true }).click();
    await page.getByRole("link", { name: "Export / restore Suite personal backup", exact: true }).click();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export Suite personal backup", exact: true }).click();
    const text = await readFile((await (await download).path())!, "utf8");
    await page.getByLabel("Choose Suite personal backup").setInputFiles({ name: "empty.json", mimeType: "application/json", buffer: Buffer.from(text) });
    await expect(page.getByRole("status")).toContainText("Preview ready");
    await page.getByLabel("Restore mode").selectOption("replace");
    const review = page.getByRole("button", { name: "Review replacement confirmation", exact: true });
    await review.focus(); await page.keyboard.press("Enter");
    const cancel = page.getByRole("button", { name: "Cancel replacement", exact: true });
    await expect(cancel).toBeFocused();
    await expect(page.getByRole("dialog", { name: "Replace selected personal data?" })).toHaveAccessibleDescription(/Selected sections.*reader.*generator.*blind.*trainer.*shared/);
    await page.keyboard.press("Escape");
    await expect(review).toBeFocused();
    await expect(page.getByRole("status")).toContainText("Preview ready");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  });
}
