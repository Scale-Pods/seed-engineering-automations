import { expect, type Locator, type Page } from "@playwright/test";

export const APP = "http://127.0.0.1:3100"; // with a (mock) API key
export const APP_NOKEY = "http://127.0.0.1:3101"; // no API key
export const MOCK = "http://127.0.0.1:4010";

export type RoleKey = "master" | "management" | "project_manager" | "technical_lead" | "senior_engineer" | "design_engineer" | "business_development" | "hr";

export const ACCOUNTS: Record<RoleKey, { email: string; pw: string; name: string; label: string }> = {
  master: { email: "sanu@seed.demo", pw: "Master@2026", name: "Sanu", label: "Master Admin" },
  management: { email: "rohan@seed.demo", pw: "Seed@2026", name: "Rohan Malhotra", label: "Leadership" },
  project_manager: { email: "priya@seed.demo", pw: "Seed@2026", name: "Priya Nair", label: "Project Manager" },
  technical_lead: { email: "arvind@seed.demo", pw: "Seed@2026", name: "Arvind Pillai", label: "Technical Lead" },
  senior_engineer: { email: "meera@seed.demo", pw: "Seed@2026", name: "Meera Krishnan", label: "Senior Engineer" },
  design_engineer: { email: "faisal@seed.demo", pw: "Seed@2026", name: "Faisal Rahman", label: "Design Engineer" },
  business_development: { email: "neha@seed.demo", pw: "Seed@2026", name: "Neha Kapoor", label: "Business Development" },
  hr: { email: "anjali@seed.demo", pw: "Seed@2026", name: "Anjali Sharma", label: "People & Culture" },
};
export const ROLES = Object.keys(ACCOUNTS) as RoleKey[];

/** Independent statement of who may open what. Written from the proposal, not copied from the app. */
export const ACCESS: Record<RoleKey, string[]> = {
  master: ["/portal", "/portal/projects", "/portal/tasks", "/portal/emails", "/portal/approvals", "/portal/leads", "/portal/clients", "/portal/people", "/portal/analytics", "/portal/ai-usage", "/portal/workflows", "/portal/audit", "/portal/programme"],
  management: ["/portal", "/portal/projects", "/portal/tasks", "/portal/emails", "/portal/approvals", "/portal/leads", "/portal/clients", "/portal/people", "/portal/analytics", "/portal/ai-usage", "/portal/workflows", "/portal/programme"],
  project_manager: ["/portal", "/portal/projects", "/portal/tasks", "/portal/emails", "/portal/approvals", "/portal/clients", "/portal/people", "/portal/analytics"],
  technical_lead: ["/portal", "/portal/projects", "/portal/tasks", "/portal/emails", "/portal/approvals", "/portal/people", "/portal/analytics"],
  senior_engineer: ["/portal", "/portal/projects", "/portal/tasks", "/portal/emails", "/portal/approvals"],
  design_engineer: ["/portal", "/portal/projects", "/portal/tasks", "/portal/emails", "/portal/approvals"],
  business_development: ["/portal", "/portal/leads", "/portal/clients", "/portal/analytics"],
  hr: ["/portal", "/portal/people", "/portal/analytics"],
};
export const ALL_ROUTES = ACCESS.master;

export async function login(page: Page, role: RoleKey, base = APP) {
  const a = ACCOUNTS[role];
  await page.context().clearCookies();
  await page.goto(`${base}/signin`);
  await page.locator("#email").fill(a.email);
  await page.locator("#password").fill(a.pw);
  await page.locator("form button[type=submit]").click();
  await page.waitForURL(/\/portal/, { timeout: 20_000 });
  await expect(page.locator("main h1, .page-head h1").first()).toBeVisible();
}

export const main = (page: Page) => page.locator("main").first();
export const denied = (page: Page) => page.getByTestId("access-denied");

/** Opens a custom Select and picks an option by visible text. */
export async function pick(page: Page, combo: Locator, option: string | RegExp) {
  await combo.click();
  const list = page.locator("[role=listbox]:visible").last();
  await expect(list).toBeVisible();
  await list.getByRole("option", { name: option }).first().click();
  await expect(page.locator("[role=listbox]:visible")).toHaveCount(0);
}

export const dialog = (page: Page) => page.getByRole("dialog").last();

/** Picks a calendar day (by its aria-label such as "22 Dec 2026") in an open date picker. */
export async function pickDay(page: Page, label: RegExp | string) {
  await page.locator("[role=dialog] [role=gridcell]", { hasText: undefined }).first().waitFor();
  await page.getByRole("gridcell", { name: label }).first().click();
}

export async function noHScroll(page: Page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over, "page scrolls sideways").toBeLessThanOrEqual(1);
}

export function collectErrors(page: Page) {
  const errs: string[] = [];
  page.on("pageerror", (e) => errs.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/favicon|Failed to load resource.*(40[134]|503)/.test(m.text())) errs.push(m.text()); });
  return errs;
}

/** Logs in as `role` in a throwaway context and returns the hrefs matching `re` on `route`. */
export async function linksFor(browser: import("@playwright/test").Browser, role: RoleKey, route: string, re: RegExp, base = APP) {
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await login(p, role, base);
  await p.goto(`${base}${route}`);
  await p.locator("main a").first().waitFor();
  const hrefs = await p.locator("main a").evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""));
  await ctx.close();
  return [...new Set(hrefs.filter((h) => re.test(h)))];
}

/** A labelled field inside the open dialog (fields use a span label, not <label>). */
export const field = (page: Page, label: string | RegExp) =>
  page.getByRole("dialog").last().locator(".field").filter({ has: page.locator(".lbl", { hasText: label }) }).first();

/** Opens the date picker in a field and picks the n-th selectable day of next month. */
export async function pickLaterDate(page: Page, f: Locator, nth = 8) {
  await f.locator(".datebtn").click();
  await page.getByRole("button", { name: "Next month" }).first().click();
  const cell = page.getByRole("gridcell").filter({ hasNot: page.locator("[disabled]") }).nth(nth);
  await cell.click();
}

export const toast = (page: Page) => page.locator("[role=status], .toast").filter({ hasText: /./ });
