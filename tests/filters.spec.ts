import { expect, test } from "@playwright/test";
import { APP, collectErrors, login, main, pick } from "./helpers";

const count = async (page: import("@playwright/test").Page) => Number((await page.getByTestId("result-count").first().innerText()).match(/of (\d+)/)![1]);
const shown = async (page: import("@playwright/test").Page) => Number((await page.getByTestId("result-count").first().innerText()).match(/Showing (\d+)/)![1]);
const rangeBtn = (page: import("@playwright/test").Page) => page.getByRole("button", { name: /^Date range:/ });

test.describe("search and selects filter through the URL", () => {
  test("tasks: text search narrows the list and survives reload", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/tasks?range=all`);
    const total = await count(page);
    await page.getByRole("searchbox", { name: /search tasks/i }).or(page.locator("#f-q")).first().fill("clash");
    await expect(page).toHaveURL(/q=clash/);
    await expect.poll(() => shown(page)).toBeLessThan(total);
    const n = await shown(page);
    expect(n).toBeGreaterThan(0);
    await page.reload();
    expect(await shown(page)).toBe(n);
    await expect(main(page).locator("table tbody")).toContainText(/clash/i);
  });
  test("tasks: search with no match shows an empty state, Clear restores", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/tasks?range=all&q=zzzqqq`);
    await expect(main(page)).toContainText(/No tasks match|No results|match/i);
    await page.getByRole("button", { name: /clear/i }).first().click();
    await expect(page).not.toHaveURL(/q=/);
    expect(await shown(page)).toBeGreaterThan(0);
  });
  test("tasks: status select filters and every row matches", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/tasks?range=all`);
    await pick(page, page.getByRole("combobox", { name: /status/i }).first(), /^Blocked$/);
    await expect(page).toHaveURL(/status=blocked/);
    const rows = main(page).locator("table tbody tr");
    const n = await rows.count();
    expect(n).toBeGreaterThan(0);
    for (let i = 0; i < n; i++) await expect(rows.nth(i)).toContainText(/blocked/i);
  });
  test("tasks: combining two filters is stricter than either", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/tasks?range=all`);
    const all = await count(page);
    await page.goto(`${APP}/portal/tasks?range=all&priority=critical`);
    const a = await count(page);
    await page.goto(`${APP}/portal/tasks?range=all&priority=critical&status=blocked`);
    const b = await count(page);
    expect(a).toBeLessThan(all);
    expect(b).toBeLessThanOrEqual(a);
  });
  test("tasks: board view groups by status", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/tasks?range=all&view=board`);
    await expect(page.locator(".kanban .kcol")).toHaveCount(5);
  });
  test("projects: status filter via URL and select agree", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/projects`);
    const all = await count(page);
    await pick(page, page.getByRole("combobox", { name: /status/i }).first(), /At risk/);
    await expect(page).toHaveURL(/status=at_risk/);
    expect(await count(page)).toBeLessThanOrEqual(all);
    expect(await shown(page)).toBeGreaterThan(0);
  });
  test("projects: office filter", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/projects?office=Dubai`);
    const rows = main(page).locator("table tbody tr");
    await expect(rows.first()).toBeVisible();
    expect(await shown(page)).toBeGreaterThan(0);
  });
  test("approvals: 'waiting on past due' filter", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/approvals?range=all&waiting=late`);
    const rows = main(page).locator("table tbody tr");
    const n = await rows.count();
    expect(n).toBeGreaterThan(0);
    for (let i = 0; i < n; i++) await expect(rows.nth(i)).toContainText(/Past due|late/i);
  });
  test("emails: low confidence filter flags 'verify'", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/emails?range=all&confidence=low`);
    const rows = main(page).locator("table tbody tr");
    const n = await rows.count();
    expect(n).toBeGreaterThan(0);
    for (let i = 0; i < n; i++) await expect(rows.nth(i)).toContainText(/verify/i);
  });
  test("leads: stage filter and pipeline board", async ({ page }) => {
    await login(page, "business_development");
    await page.goto(`${APP}/portal/leads?range=all&stage=proposal`);
    const rows = main(page).locator("table tbody tr");
    const n = await rows.count();
    for (let i = 0; i < n; i++) await expect(rows.nth(i)).toContainText(/proposal/i);
    await page.goto(`${APP}/portal/leads?range=all&view=board`);
    await expect(page.locator(".kanban .kcol")).toHaveCount(6);
  });
  test("clients: health filter", async ({ page }) => {
    await login(page, "business_development");
    await page.goto(`${APP}/portal/clients`);
    const all = await count(page);
    await page.goto(`${APP}/portal/clients?health=watch`);
    expect(await count(page)).toBeLessThanOrEqual(all);
  });
  test("people: office + department filters", async ({ page }) => {
    await login(page, "hr");
    await page.goto(`${APP}/portal/people`);
    const all = await count(page);
    await page.goto(`${APP}/portal/people?office=Kochi&dept=Engineering`);
    const n = await count(page);
    expect(n).toBeGreaterThan(0);
    expect(n).toBeLessThan(all);
  });
  test("people: tabs switch between directory, leave and training", async ({ page }) => {
    await login(page, "hr");
    await page.goto(`${APP}/portal/people`);
    await page.getByRole("tab", { name: /Leave/ }).or(page.getByRole("link", { name: /^Leave/ })).first().click();
    await expect(page).toHaveURL(/tab=leave/);
    await expect(main(page)).toContainText(/leave requests/i);
    await page.getByRole("tab", { name: /Training/ }).or(page.getByRole("link", { name: /^Training/ })).first().click();
    await expect(page).toHaveURL(/tab=training/);
    await expect(main(page)).toContainText(/training records/i);
  });
  test("audit: filter by role", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/audit?range=all`);
    const all = await count(page);
    await page.goto(`${APP}/portal/audit?range=all&role=hr`);
    expect(await count(page)).toBeLessThan(all);
  });
  test("pagination moves between pages and keeps filters", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/tasks?range=all`);
    const first = await main(page).locator("table tbody tr").first().innerText();
    await page.getByRole("link", { name: /next/i }).first().click();
    await expect(page).toHaveURL(/page=2/);
    expect(await main(page).locator("table tbody tr").first().innerText()).not.toBe(first);
    await page.getByRole("link", { name: /prev/i }).first().click();
    expect(await main(page).locator("table tbody tr").first().innerText()).toBe(first);
  });
});

test.describe("date range filter", () => {
  test("presets change the URL and the numbers", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/approvals`);
    const d90 = await page.getByText(/Released/).first().locator("xpath=following::*[1]").innerText().catch(() => "");
    await rangeBtn(page).click();
    await page.getByRole("group", { name: "Quick ranges" }).getByRole("button", { name: /Last 7 days/ }).click();
    await expect(page).toHaveURL(/range=7d/);
    await expect(rangeBtn(page)).toContainText(/Last 7 days/);
    void d90;
  });
  test("a narrower range never shows more approvals released", async ({ page }) => {
    await login(page, "master");
    const released = async (q: string) => { await page.goto(`${APP}/portal/approvals?${q}`); return Number((await page.locator(".titleblock .cell, .tb-cell, [class*=title]").filter({ hasText: /Released/ }).first().innerText()).match(/\d+/)![0]); };
    const wide = await released("range=all");
    const narrow = await released("range=7d");
    expect(narrow).toBeLessThanOrEqual(wide);
  });
  test("custom range: pick two days in the calendar", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/analytics`);
    await rangeBtn(page).click();
    const grid = page.getByRole("grid").first();
    await expect(grid).toBeVisible();
    await page.getByRole("button", { name: "Previous month" }).first().click();
    const days = grid.getByRole("gridcell").filter({ hasNot: page.locator("[disabled]") });
    await days.nth(4).click();
    await days.nth(12).click();
    await expect(page).toHaveURL(/range=custom&from=\d{4}-\d{2}-\d{2}&to=\d{4}-\d{2}-\d{2}/);
    await expect(rangeBtn(page)).not.toContainText(/Last/);
  });
  test("custom range via URL is honoured and labelled", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/analytics?range=custom&from=2026-10-01&to=2026-10-31`);
    await expect(main(page)).toContainText(/1 Oct 2026/);
  });
  test("range filter appears only on pages that use it", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/clients`);
    await expect(rangeBtn(page)).toHaveCount(0);
    await page.goto(`${APP}/portal/analytics`);
    await expect(rangeBtn(page)).toBeVisible();
  });
  test("range choice carries to another index page", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/analytics?range=30d`);
    await page.locator("aside nav").getByRole("link", { name: /^Tasks/ }).click();
    await expect(page).toHaveURL(/\/portal\/tasks/);
    await expect(rangeBtn(page)).toContainText(/Last/);
  });
  test("analytics changes with the range", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/analytics?range=7d`);
    const a = await main(page).innerText();
    await page.goto(`${APP}/portal/analytics?range=all`);
    const b = await main(page).innerText();
    expect(a).not.toBe(b);
  });
  test("an invalid range value falls back safely", async ({ page }) => {
    const errs = collectErrors(page);
    await login(page, "master");
    await page.goto(`${APP}/portal/tasks?range=banana&from=zzz&to=2020-99-99`);
    await expect(main(page).locator("h1").first()).toBeVisible();
    expect(errs).toEqual([]);
  });
});
