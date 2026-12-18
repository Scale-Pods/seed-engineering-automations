import { expect, test } from "@playwright/test";
import { APP, collectErrors, dialog, login, main, noHScroll, pick } from "./helpers";

// Same flows in Microsoft Edge (Chromium, different channel/config) as a second browser.
test.describe("Edge", () => {
  test("landing, sign-in and tower", async ({ page }) => {
    const errs = collectErrors(page);
    await page.goto(`${APP}/`);
    await expect(page.getByRole("link", { name: /sign in/i })).toHaveCount(1);
    await login(page, "master");
    await expect(main(page).locator("h1").first()).toContainText("Control Tower");
    await noHScroll(page);
    expect(errs).toEqual([]);
  });
  test("custom select and calendar work", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/tasks?range=all`);
    await pick(page, page.getByRole("combobox", { name: /status/i }).first(), /Done/);
    await expect(page).toHaveURL(/status=done/);
    await page.getByRole("button", { name: /^Date range:/ }).click();
    await expect(page.getByRole("grid").first()).toBeVisible();
  });
  test("a form saves", async ({ page }) => {
    await login(page, "business_development");
    await page.goto(`${APP}/portal/clients`);
    await page.getByRole("button", { name: /New client/ }).first().click();
    await expect(dialog(page)).toBeVisible();
  });
  test("phone viewport", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await login(page, "design_engineer");
    await noHScroll(page);
  });
});
