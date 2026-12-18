import { expect, test } from "@playwright/test";
import { ALL_ROUTES, APP, dialog, login, main } from "./helpers";

test.describe("custom controls, no native widgets", () => {
  for (const route of ALL_ROUTES) {
    test(`${route} has no native <select> or date <input>`, async ({ page }) => {
      await login(page, "master");
      await page.goto(`${APP}${route}`);
      await page.waitForLoadState("networkidle");
      await expect(page.locator("select")).toHaveCount(0);
      await expect(page.locator("input[type=date], input[type=datetime-local], input[type=month], input[type=time]")).toHaveCount(0);
    });
  }
  test("forms (modals) also contain no native select or date input", async ({ page }) => {
    await login(page, "master");
    for (const [route, btn] of [["/portal/tasks", /New task/], ["/portal/leads", /New lead/], ["/portal/people", /Add person|New person/]] as const) {
      await page.goto(`${APP}${route}`);
      await page.getByRole("button", { name: btn }).first().click();
      await expect(dialog(page)).toBeVisible();
      await expect(page.locator("select, input[type=date]")).toHaveCount(0);
      await page.keyboard.press("Escape");
    }
  });
  test("Select: keyboard open, arrow, Enter picks, Escape closes", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/tasks?range=all`);
    const combo = page.getByRole("combobox", { name: /status/i }).first();
    await combo.focus();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("listbox")).toBeVisible();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("listbox")).toHaveCount(0);
    await expect(page).toHaveURL(/status=/);
    await combo.focus();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("listbox")).toHaveCount(0);
  });
  test("Select: exposes combobox/listbox/option roles with aria-expanded", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/tasks?range=all`);
    const combo = page.getByRole("combobox", { name: /status/i }).first();
    await expect(combo).toHaveAttribute("aria-expanded", "false");
    await combo.click();
    await expect(combo).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByRole("option").first()).toBeVisible();
    expect(await page.getByRole("option").count()).toBeGreaterThan(3);
  });
  test("Select: long lists are searchable", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/tasks?range=all`);
    await page.getByRole("button", { name: "New task" }).or(page.getByRole("button", { name: /New task/ })).first().click();
    const d = dialog(page);
    await d.getByRole("combobox").nth(1).click(); // assignee
    const search = page.getByLabel("Search options");
    await expect(search).toBeVisible();
    const before = await page.getByRole("option").count();
    await search.fill("faisal");
    await expect.poll(() => page.getByRole("option").count()).toBeLessThan(before);
    await expect(page.getByRole("option").first()).toContainText(/Faisal/);
  });
  test("Select closes on outside click", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/tasks?range=all`);
    await page.getByRole("combobox", { name: /status/i }).first().click();
    await expect(page.getByRole("listbox")).toBeVisible();
    await main(page).locator("h1").first().click();
    await expect(page.getByRole("listbox")).toHaveCount(0);
  });
  test("DatePicker: past days are disabled when a minimum is set", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/tasks?range=all`);
    await page.getByRole("button", { name: /New task/ }).first().click();
    await dialog(page).locator(".datebtn").click();
    await expect(page.getByRole("grid")).toBeVisible();
    expect(await page.getByRole("gridcell", { disabled: true }).count()).toBeGreaterThan(0);
  });
  test("DatePicker: month navigation and picking sets the field", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/tasks?range=all`);
    await page.getByRole("button", { name: /New task/ }).first().click();
    const field = dialog(page).locator(".datebtn");
    await field.click();
    await page.getByRole("button", { name: "Next month" }).click();
    const cell = page.getByRole("gridcell").filter({ hasNot: page.locator("[disabled]") }).nth(10);
    const label = await cell.getAttribute("aria-label");
    await cell.click();
    await expect(page.getByRole("grid")).toHaveCount(0);
    await expect(field).toContainText(label!.replace(/^0/, ""));
  });
  test("DatePicker: arrow keys move focus across days", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/analytics`);
    await page.getByRole("button", { name: /^Date range:/ }).click();
    const cells = page.getByRole("gridcell");
    await cells.nth(10).focus();
    const before = await page.evaluate(() => document.activeElement?.getAttribute("aria-label"));
    await page.keyboard.press("ArrowRight");
    const after = await page.evaluate(() => document.activeElement?.getAttribute("aria-label"));
    expect(after).not.toBe(before);
  });
  test("Modal traps focus, closes on Escape and returns focus", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/tasks?range=all`);
    const open = page.getByRole("button", { name: /New task/ }).first();
    await open.click();
    await expect(dialog(page)).toBeVisible();
    for (let i = 0; i < 25; i++) await page.keyboard.press("Tab");
    expect(await page.evaluate(() => !!document.activeElement?.closest("[role=dialog]"))).toBe(true);
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    await expect(open).toBeFocused();
  });
});
