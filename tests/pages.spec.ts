import { expect, test } from "@playwright/test";
import { APP, ALL_ROUTES, ACCESS, ROLES, collectErrors, denied, linksFor, login, main, noHScroll } from "./helpers";

test.describe("every page renders for the master", () => {
  for (const route of ALL_ROUTES) {
    test(`${route} renders with no console errors and no sideways scroll`, async ({ page }) => {
      const errs = collectErrors(page);
      await login(page, "master");
      await page.goto(`${APP}${route}`);
      await expect(main(page).locator("h1").first()).toBeVisible();
      await expect(denied(page)).toHaveCount(0);
      await page.waitForLoadState("networkidle");
      await noHScroll(page);
      expect(errs, errs.join("\n")).toEqual([]);
    });
  }
});

test.describe("detail pages open from the list", () => {
  const cases: [string, RegExp][] = [
    ["/portal/projects", /\/portal\/projects\/PRJ-\d+$/],
    ["/portal/tasks", /\/portal\/tasks\/TSK-\d+$/],
    ["/portal/emails", /\/portal\/emails\/THR-\d+$/],
    ["/portal/approvals", /\/portal\/approvals\/APR-\d+$/],
    ["/portal/leads", /\/portal\/leads\/[^/?#]+$/],
    ["/portal/clients", /\/portal\/clients\/[^/?#]+$/],
    ["/portal/people", /\/portal\/people\/[^/?#]+$/],
  ];
  for (const [list, re] of cases) {
    test(`click-through from ${list}`, async ({ page }) => {
      const errs = collectErrors(page);
      await login(page, "master");
      await page.goto(`${APP}${list}`);
      const link = page.locator("main a").evaluateAll((as, src) => as.map((a) => a.getAttribute("href") ?? "").find((h) => new RegExp(src).test(h)), re.source);
      const href = await link;
      expect(href, "list links to a record").toBeTruthy();
      await page.locator(`main a[href="${href}"]`).first().click();
      await expect(page).toHaveURL(new RegExp(`${href}$`));
      await expect(main(page).locator("h1").first()).toBeVisible();
      await expect(denied(page)).toHaveCount(0);
      expect(errs, errs.join("\n")).toEqual([]);
    });
  }
  test("project detail tabs all render", async ({ page, browser }) => {
    await login(page, "master");
    for (const tab of ["overview", "lifecycle", "tasks", "approvals", "emails", "team", "notes"]) {
      await page.goto(`${APP}/portal/projects/PRJ-2401?tab=${tab}`);
      await expect(main(page).locator("h1").first()).toBeVisible();
      await expect(denied(page)).toHaveCount(0);
    }
    const lc = await page.goto(`${APP}/portal/projects/PRJ-2401?tab=lifecycle`).then(() => main(page).innerText());
    for (const stage of ["Project Initiation", "Concept Design", "Schematic Design", "Detailed Design", "Tender Documentation", "Site Supervision"]) expect(lc).toContain(stage);
  });
  test("unknown record id is refused, not a crash", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/projects/PRJ-0000`);
    await expect(denied(page)).toBeVisible();
    await page.goto(`${APP}/portal/tasks/TSK-0`);
    await expect(denied(page)).toBeVisible();
  });
  test("unknown URL shows the not-found page", async ({ page }) => {
    await login(page, "master");
    const res = await page.goto(`${APP}/portal/does-not-exist`);
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("link", { name: /back to the portal/i })).toBeVisible();
  });
});

test.describe("proposal content is present", () => {
  test("control tower is the project control tower", async ({ page }) => {
    await login(page, "master");
    await expect(main(page).locator("h1").first()).toHaveText(/Control Tower/);
    for (const k of [/live projects/i, /overdue tasks/i, /pending approvals/i]) await expect(main(page)).toContainText(k);
  });
  test("email intelligence shows the four-step process and the human-in-the-loop rule", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/emails`);
    for (const k of [/Scan authorised threads/, /Extract action items/, /Human verification/, /Sync & trace/, /AI assists, people decide/]) await expect(main(page)).toContainText(k);
  });
  test("approvals show the maker-checker chain", async ({ page, browser }) => {
    const [apr] = await linksFor(browser, "master", "/portal/approvals", /\/portal\/approvals\/APR-\d+$/);
    await login(page, "master");
    await page.goto(`${APP}${apr}`);
    await expect(main(page)).toContainText(/Approval chain/);
    await expect(main(page)).toContainText(/Design Engineer|Technical check|Senior Engineer/);
  });
  test("workflows page lists the six stages and value-band chains", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/workflows`);
    for (const s of ["Project Initiation", "Concept Design", "Schematic Design", "Detailed Design", "Tender Documentation", "Site Supervision"]) await expect(main(page)).toContainText(s);
    for (const b of ["Standard", "Major", "Strategic"]) await expect(main(page)).toContainText(b);
  });
  test("programme page has the four phases and commercials", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/programme`);
    for (const k of ["Discovery", "Pilot Build", "Validation", "Rollout", "₹8,000", "₹28,000"]) await expect(main(page)).toContainText(k);
  });
  test("search finds a project and respects role scope", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/search?q=harbour`);
    await expect(main(page)).toContainText("Harbour Point");
    await login(page, "hr");
    await page.goto(`${APP}/portal/search?q=harbour`);
    await expect(main(page)).not.toContainText("Harbour Point Mixed-Use");
  });
  test("topbar search submits to the search page", async ({ page }) => {
    await login(page, "master");
    await page.getByRole("searchbox").or(page.getByPlaceholder(/Search projects/)).first().fill("cobalt");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/search\?q=cobalt/);
    await expect(main(page)).toContainText("Cobalt Bay");
  });
});

test.describe("each role's landing desk loads", () => {
  for (const r of ROLES) {
    test(`${r} desk`, async ({ page }) => {
      const errs = collectErrors(page);
      await login(page, r);
      await page.waitForLoadState("networkidle");
      await expect(main(page).locator("h1").first()).toBeVisible();
      expect(ACCESS[r]).toContain("/portal");
      expect(errs, errs.join("\n")).toEqual([]);
    });
  }
});
