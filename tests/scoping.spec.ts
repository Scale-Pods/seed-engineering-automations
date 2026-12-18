import { expect, test } from "@playwright/test";
import { APP, login, main, denied, linksFor } from "./helpers";

// Reads the first project/task/approval id a page links to.
async function firstHref(page: import("@playwright/test").Page, re: RegExp) {
  const hrefs = await page.locator("main a").evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""));
  return hrefs.find((h) => re.test(h));
}

test.describe("data is scoped to the role", () => {
  test("design engineer sees only their own tasks", async ({ page }) => {
    await login(page, "design_engineer");
    await page.goto(`${APP}/portal/tasks`);
    const rows = page.locator("main table tbody tr");
    await expect(rows.first()).toBeVisible();
    const who = await page.locator("main table tbody tr td").allInnerTexts();
    expect(who.join(" ")).not.toMatch(/Suresh Iyer|Hanan Yousef|Tariq Aziz/);
  });
  test("design engineer cannot open another engineer's task by URL", async ({ page, browser }) => {
    const ctx = await browser.newContext();
    const other = await ctx.newPage();
    await login(other, "master");
    await other.goto(`${APP}/portal/tasks`);
    const hrefs = await other.locator("main a").evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""));
    const all = hrefs.filter((h) => /\/portal\/tasks\/TSK-\d+/.test(h));
    await ctx.close();
    await login(page, "design_engineer");
    await page.goto(`${APP}/portal/tasks`);
    const mine = new Set((await page.locator("main a").evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""))).filter((h) => /TSK-/.test(h)));
    const foreign = all.find((h) => !mine.has(h));
    expect(foreign, "found a task the engineer does not own").toBeTruthy();
    await page.goto(`${APP}${foreign}`);
    await expect(denied(page)).toBeVisible();
  });
  test("master sees more tasks than a design engineer", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/tasks?range=all`);
    const m = Number((await page.getByText(/Showing \d+ of \d+/).first().innerText()).match(/of (\d+)/)![1]);
    await login(page, "design_engineer");
    await page.goto(`${APP}/portal/tasks?range=all`);
    const d = Number((await page.getByText(/Showing \d+ of \d+/).first().innerText()).match(/of (\d+)/)![1]);
    expect(m).toBeGreaterThan(d);
    expect(d).toBeGreaterThan(0);
  });
  test("project manager only sees their own projects", async ({ page }) => {
    await login(page, "project_manager");
    await page.goto(`${APP}/portal/projects`);
    const pm = Number((await page.getByText(/Showing \d+ of \d+/).first().innerText()).match(/of (\d+)/)![1]);
    await login(page, "master");
    await page.goto(`${APP}/portal/projects`);
    const all = Number((await page.getByText(/Showing \d+ of \d+/).first().innerText()).match(/of (\d+)/)![1]);
    expect(pm).toBeLessThan(all);
    expect(pm).toBeGreaterThan(0);
  });
  test("a PM cannot open a project they do not run", async ({ page, browser }) => {
    const ctx = await browser.newContext();
    const m = await ctx.newPage();
    await login(m, "master");
    await m.goto(`${APP}/portal/projects`);
    const all = (await m.locator("main a").evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""))).filter((h) => /\/portal\/projects\/PRJ-/.test(h));
    await ctx.close();
    await login(page, "project_manager");
    await page.goto(`${APP}/portal/projects`);
    const mine = new Set((await page.locator("main a").evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""))).filter((h) => /PRJ-/.test(h)));
    const foreign = [...new Set(all)].find((h) => !mine.has(h))!;
    await page.goto(`${APP}${foreign}`);
    await expect(denied(page)).toBeVisible();
  });
  test("business development cannot open project detail", async ({ page }) => {
    await login(page, "business_development");
    await page.goto(`${APP}/portal/projects/PRJ-2401`);
    await expect(denied(page)).toBeVisible();
  });
  test("business development cannot open an approval that exists", async ({ page, browser }) => {
    const [apr] = await linksFor(browser, "master", "/portal/approvals", /\/portal\/approvals\/APR-/);
    expect(apr).toBeTruthy();
    await login(page, "business_development");
    await page.goto(`${APP}${apr}`);
    await expect(denied(page)).toBeVisible();
  });
  test("HR cannot open a lead or a client that exists", async ({ page, browser }) => {
    const [lead] = await linksFor(browser, "master", "/portal/leads", /\/portal\/leads\/[^/?#]+$/);
    const [client] = await linksFor(browser, "master", "/portal/clients", /\/portal\/clients\/[^/?#]+$/);
    expect(lead && client).toBeTruthy();
    await login(page, "hr");
    await page.goto(`${APP}${lead}`);
    await expect(denied(page)).toBeVisible();
    await page.goto(`${APP}${client}`);
    await expect(denied(page)).toBeVisible();
  });
  test("master can open that same lead and client", async ({ page, browser }) => {
    const [lead] = await linksFor(browser, "master", "/portal/leads", /\/portal\/leads\/[^/?#]+$/);
    const [client] = await linksFor(browser, "master", "/portal/clients", /\/portal\/clients\/[^/?#]+$/);
    await login(page, "master");
    await page.goto(`${APP}${lead}`);
    await expect(denied(page)).toHaveCount(0);
    await expect(page.locator("main h1")).toBeVisible();
    await page.goto(`${APP}${client}`);
    await expect(denied(page)).toHaveCount(0);
  });
  test("contract fees are hidden from engineers but shown to the master", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/projects`);
    await expect(main(page)).toContainText(/₹/);
    await login(page, "design_engineer");
    await page.goto(`${APP}/portal/projects`);
    await expect(main(page)).not.toContainText(/₹\s?\d/);
  });
  test("salary band and leave balance are HR-only", async ({ page }) => {
    await login(page, "project_manager");
    await page.goto(`${APP}/portal/people`);
    await expect(main(page)).not.toContainText(/Leave left/);
    const href = await firstHref(page, /\/portal\/people\/[^/?#]+$/);
    await page.goto(`${APP}${href}`);
    await expect(main(page)).not.toContainText(/Salary band|Leave balance/);
    await login(page, "hr");
    await page.goto(`${APP}/portal/people`);
    await expect(main(page)).toContainText(/Leave left/);
    const h2 = await firstHref(page, /\/portal\/people\/[^/?#]+$/);
    await page.goto(`${APP}${h2}`);
    await expect(main(page)).toContainText(/Salary band/);
  });
  test("a design engineer sees only themself in the people API-free scope", async ({ page }) => {
    await login(page, "design_engineer");
    await page.goto(`${APP}/portal/people`);
    await expect(denied(page)).toBeVisible();
  });
  test("only the master reads the audit log", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/audit`);
    await expect(page.locator("main table tbody tr").first()).toBeVisible();
    await login(page, "management");
    await page.goto(`${APP}/portal/audit`);
    await expect(denied(page)).toBeVisible();
  });
  test("management reads AI usage but cannot edit governance", async ({ page }) => {
    await login(page, "management");
    await page.goto(`${APP}/portal/ai-usage`);
    await expect(page.getByTestId("budget-Engineering")).toBeVisible();
    await page.goto(`${APP}/portal/workflows`);
    await expect(page.getByRole("button", { name: /save/i })).toHaveCount(0);
    await login(page, "master");
    await page.goto(`${APP}/portal/workflows`);
    await expect(page.getByRole("button", { name: /save/i }).first()).toBeVisible();
  });
  test("each role's control tower is different", async ({ page }) => {
    const seen = new Set<string>();
    for (const r of ["master", "design_engineer", "business_development", "hr"] as const) {
      await login(page, r);
      seen.add(await page.locator("main h1").first().innerText());
    }
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });
});
