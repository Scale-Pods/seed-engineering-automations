import { expect, test } from "@playwright/test";
import { ACCESS, APP, ROLES, collectErrors, login, main, noHScroll } from "./helpers";

const SIZES = [
  { name: "phone-s", w: 320, h: 640 },
  { name: "phone", w: 390, h: 844 },
  { name: "tablet", w: 768, h: 1024 },
  { name: "laptop", w: 1280, h: 800 },
  { name: "wide", w: 1920, h: 1080 },
];
const PAGES = ["/portal", "/portal/projects", "/portal/tasks", "/portal/approvals", "/portal/emails", "/portal/analytics", "/portal/leads", "/portal/people", "/portal/workflows"];

test.describe("no sideways scrolling at any size", () => {
  for (const s of SIZES) {
    test(`public pages at ${s.name} (${s.w}px)`, async ({ page }) => {
      await page.setViewportSize({ width: s.w, height: s.h });
      for (const u of ["/", "/signin"]) { await page.goto(`${APP}${u}`); await page.locator("h1").first().waitFor(); await noHScroll(page); }
    });
    for (const route of PAGES) {
      test(`${route} at ${s.name} (${s.w}px)`, async ({ page }) => {
        const errs = collectErrors(page);
        await page.setViewportSize({ width: s.w, height: s.h });
        await login(page, "master");
        await page.goto(`${APP}${route}`);
        await expect(main(page).locator("h1").first()).toBeVisible();
        await page.waitForLoadState("networkidle");
        await noHScroll(page);
        expect(errs).toEqual([]);
      });
    }
  }
});

test.describe("layout adapts", () => {
  test("phone: sidebar is a drawer opened from the menu button", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await login(page, "master");
    const aside = page.locator("aside[aria-label='Main navigation']");
    await expect(aside).not.toBeInViewport();
    await page.getByRole("button", { name: "Open menu" }).click();
    await expect(aside).toBeInViewport();
    await aside.getByRole("link", { name: /^Projects/ }).click();
    await expect(page).toHaveURL(/\/portal\/projects/);
    await expect(aside).not.toBeInViewport();
  });
  test("desktop: sidebar is always visible, menu button hidden", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await login(page, "master");
    await expect(page.locator("aside[aria-label='Main navigation']")).toBeInViewport();
    await expect(page.getByRole("button", { name: "Open menu" })).toBeHidden();
  });
  test("phone: tables become stacked cards with labels", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await login(page, "master");
    await page.goto(`${APP}/portal/tasks?range=all`);
    const cell = main(page).locator("table tbody tr td").nth(1);
    await expect(cell).toBeVisible();
    const display = await main(page).locator("table tbody tr").first().evaluate((el) => getComputedStyle(el).display);
    expect(display).not.toBe("table-row");
  });
  test("phone: assistant drawer fits the screen", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await login(page, "master");
    await page.getByRole("button", { name: /Open the Engineering Intelligence Assistant/ }).click();
    const box = await page.getByTestId("assistant").boundingBox();
    expect(box!.width).toBeLessThanOrEqual(390);
    expect(box!.x).toBeGreaterThanOrEqual(0);
  });
  test("phone: a modal form fits and scrolls", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await login(page, "master");
    await page.goto(`${APP}/portal/tasks?range=all`);
    await page.getByRole("button", { name: /New task/ }).first().click();
    const box = await page.getByRole("dialog").last().boundingBox();
    expect(box!.width).toBeLessThanOrEqual(360);
    expect(box!.height).toBeLessThanOrEqual(640);
  });
  test("phone: dropdown and calendar popovers stay inside the viewport", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await login(page, "master");
    await page.goto(`${APP}/portal/analytics`);
    await page.getByRole("button", { name: /^Date range:/ }).click();
    const pop = page.getByRole("dialog").last();
    const b = await pop.boundingBox();
    expect(b!.x).toBeGreaterThanOrEqual(-1);
    expect(b!.x + b!.width).toBeLessThanOrEqual(361);
  });
  test("touch targets are at least 36px tall for primary buttons", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await login(page, "master");
    await page.goto(`${APP}/portal/tasks?range=all`);
    const h = await page.getByRole("button", { name: /New task/ }).first().evaluate((el) => el.getBoundingClientRect().height);
    expect(h).toBeGreaterThanOrEqual(36);
  });
  test("tower grid reflows: more columns on desktop than on phone", async ({ page }) => {
    await login(page, "master");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${APP}/portal`);
    const wide = await page.locator(".titleblock").first().evaluate((el) => el.getBoundingClientRect().height);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    const narrow = await page.locator(".titleblock").first().evaluate((el) => el.getBoundingClientRect().height);
    expect(narrow).toBeGreaterThan(wide);
  });
});

test.describe("every role's desk is usable on a phone", () => {
  for (const r of ROLES) {
    test(`${r} on 390px`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await login(page, r);
      for (const route of ACCESS[r].slice(0, 4)) {
        await page.goto(`${APP}${route}`);
        await expect(main(page).locator("h1").first()).toBeVisible();
        await noHScroll(page);
      }
    });
  }
});
