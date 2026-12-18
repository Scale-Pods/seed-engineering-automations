import { expect, test } from "@playwright/test";
import { ACCESS, ACCOUNTS, ALL_ROUTES, ROLES, denied, login, main, type RoleKey } from "./helpers";

const NAV_LABELS: Record<RoleKey, string[]> = {
  master: ["Control Tower", "Projects", "Tasks", "Email Intelligence", "Approvals", "Leads", "Clients", "People", "Analytics", "AI Usage", "Workflows", "Audit Log", "Programme"],
  management: ["Control Tower", "Projects", "Tasks", "Email Intelligence", "Approvals", "Leads", "Clients", "People", "Analytics", "AI Usage", "Workflows", "Programme"],
  project_manager: ["Control Tower", "Projects", "Tasks", "Email Intelligence", "Approvals", "Clients", "People", "Analytics"],
  technical_lead: ["Control Tower", "Projects", "Tasks", "Email Intelligence", "Approvals", "People", "Analytics"],
  senior_engineer: ["My Desk", "Projects", "Tasks", "Email Intelligence", "Approvals"],
  design_engineer: ["My Desk", "Projects", "My Tasks", "Email Intelligence", "Approvals"],
  business_development: ["Pipeline Desk", "Leads", "Clients", "Analytics"],
  hr: ["People Desk", "People & Allocation", "Analytics"],
};

test.describe("sidebar shows only what the role may open", () => {
  for (const r of ROLES) {
    test(`${r}: sidebar links`, async ({ page }) => {
      await login(page, r);
      const nav = page.locator("aside[aria-label='Main navigation'] nav a");
      await expect(nav.first()).toBeVisible(); // the sidebar streams in behind Suspense
      await expect(nav).toHaveCount(NAV_LABELS[r].length);
      const links = await nav.allInnerTexts();
      const clean = links.map((t) => t.replace(/\s*\d+\s*$/, "").trim());
      expect(clean).toEqual(NAV_LABELS[r]);
    });
  }
});

test.describe("typing a forbidden URL is refused", () => {
  for (const r of ROLES) {
    const blocked = ALL_ROUTES.filter((x) => !ACCESS[r].includes(x));
    for (const route of blocked) {
      test(`${r} cannot open ${route}`, async ({ page }) => {
        await login(page, r);
        await page.goto(route);
        await expect(denied(page)).toBeVisible();
      });
    }
    for (const route of ACCESS[r]) {
      test(`${r} can open ${route}`, async ({ page }) => {
        await login(page, r);
        await page.goto(route);
        await expect(denied(page)).toHaveCount(0);
        await expect(main(page).locator("h1").first()).toBeVisible();
      });
    }
  }
});
