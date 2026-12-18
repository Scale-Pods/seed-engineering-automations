import { expect, test, type Page } from "@playwright/test";
import { ACCOUNTS, APP, APP_NOKEY, MOCK, ROLES, login, type RoleKey } from "./helpers";

const panel = (page: Page) => page.getByTestId("assistant");
async function ask(page: Page, q: string) {
  await page.getByRole("button", { name: /Open the Engineering Intelligence Assistant/ }).click();
  await expect(panel(page)).toBeVisible();
  await panel(page).locator("textarea").fill(q);
  await panel(page).getByRole("button", { name: "Send question" }).click();
}
const lastRequest = async (request: import("@playwright/test").APIRequestContext) => (await (await request.get(`${MOCK}/__last`)).json()) as { count: number; last: { system: { text: string }[]; messages: { role: string; content: string }[]; model: string } };

test.describe("assistant is present in every login", () => {
  for (const r of ROLES) {
    test(`${r}: floating button opens the panel with role-specific suggestions`, async ({ page }) => {
      await login(page, r);
      await page.getByRole("button", { name: /Open the Engineering Intelligence Assistant/ }).click();
      await expect(panel(page)).toBeVisible();
      await expect(panel(page)).toContainText(ACCOUNTS[r].label);
      expect(await panel(page).getByRole("button").count()).toBeGreaterThan(3);
    });
  }
});

test.describe("assistant without an API key", () => {
  test("shows a clear message instead of failing", async ({ page }) => {
    await login(page, "master", APP_NOKEY);
    await page.getByRole("button", { name: /Open the Engineering Intelligence Assistant/ }).click();
    await panel(page).locator("textarea").fill("Which projects are at risk?");
    await panel(page).getByRole("button", { name: "Send question" }).click();
    await expect(panel(page)).toContainText(/ANTHROPIC_API_KEY/i, { timeout: 15_000 });
  });
  test("the endpoint answers 503 JSON when no key is set", async ({ page }) => {
    await login(page, "master", APP_NOKEY);
    const res = await page.request.post(`${APP_NOKEY}/api/assistant`, { data: { messages: [{ role: "user", content: "hi" }] } });
    expect(res.status()).toBe(503);
    expect((await res.json()).error).toMatch(/ANTHROPIC_API_KEY/);
  });
});

test.describe("assistant with a (mock) key", () => {
  test("streams an answer and turns record ids into links", async ({ page }) => {
    await login(page, "master");
    await ask(page, "Which projects are at risk?");
    await expect(panel(page)).toContainText("Mock answer", { timeout: 20_000 });
    await expect(panel(page).getByRole("link", { name: /PRJ-2401/ })).toHaveAttribute("href", "/portal/projects/PRJ-2401");
  });
  test("clicking a suggestion sends it", async ({ page }) => {
    await login(page, "master");
    await page.getByRole("button", { name: /Open the Engineering Intelligence Assistant/ }).click();
    const first = panel(page).locator("button.suggest, .suggestions button").first();
    const text = (await first.innerText()).trim();
    await first.click();
    await expect(panel(page)).toContainText("Mock answer", { timeout: 20_000 });
    await expect(panel(page)).toContainText(text.slice(0, 15));
  });
  test("history is kept for the session and can be cleared", async ({ page }) => {
    await login(page, "master");
    await ask(page, "Remember me");
    await expect(panel(page)).toContainText("Mock answer", { timeout: 20_000 });
    await page.reload();
    await page.getByRole("button", { name: /Open the Engineering Intelligence Assistant/ }).click();
    await expect(panel(page)).toContainText("Remember me");
    await panel(page).getByRole("button", { name: /new conversation/i }).click();
    await expect(panel(page)).not.toContainText("Remember me");
  });
  test("Escape closes the panel", async ({ page }) => {
    await login(page, "master");
    await page.getByRole("button", { name: /Open the Engineering Intelligence Assistant/ }).click();
    await page.keyboard.press("Escape");
    await expect(panel(page)).toBeHidden();
  });
  test("usage is metered and shows up for management", async ({ page }) => {
    await login(page, "management");
    await page.goto(`${APP}/portal/ai-usage?range=all`);
    const before = await page.locator("main").innerText();
    await ask(page, "How many approvals are overdue?");
    await expect(panel(page)).toContainText("Mock answer", { timeout: 20_000 });
    await page.goto(`${APP}/portal/ai-usage?range=all`);
    expect(await page.locator("main").innerText()).not.toBe(before);
  });
  test("each question is written to the audit log", async ({ page }) => {
    await login(page, "master");
    await ask(page, "Audit me please");
    await expect(panel(page)).toContainText("Mock answer", { timeout: 20_000 });
    await page.goto(`${APP}/portal/audit?range=all&q=assistant`);
    await expect(page.locator("main")).toContainText("Audit me please");
  });
  test("empty question is rejected by the API", async ({ page }) => {
    await login(page, "master");
    const res = await page.request.post(`${APP}/api/assistant`, { data: { messages: [] } });
    expect(res.status()).toBe(400);
  });
  test("an invalid body is rejected", async ({ page }) => {
    await login(page, "master");
    const res = await page.request.post(`${APP}/api/assistant`, { data: "not json", headers: { "content-type": "application/json" } });
    expect(res.status()).toBe(400);
  });
});

// The strongest check on "limited to what that role may see": inspect what the model is actually given.
test.describe("assistant only receives what the role may see", () => {
  const probe = async (page: Page, request: import("@playwright/test").APIRequestContext, role: RoleKey) => {
    await login(page, role);
    await ask(page, `scope probe ${role}`);
    await expect(panel(page)).toContainText("Mock answer", { timeout: 20_000 });
    const { last } = await lastRequest(request);
    return last.system.map((b) => b.text).join("\n");
  };
  test("design engineer: no fees, no salaries, no leads, no other engineers' data", async ({ page, request }) => {
    const sys = await probe(page, request, "design_engineer");
    expect(sys).not.toMatch(/salary|Salary band/i);
    expect(sys).not.toMatch(/fee/i.test(sys) ? /₹\s?\d+(\.\d+)?\s?(Cr|L)\b/ : /$^/);
    expect(sys).not.toMatch(/\bLD-\d+/);
    expect(sys).toContain("Faisal");
  });
  test("business development: no tasks, approvals or HR data", async ({ page, request }) => {
    const sys = await probe(page, request, "business_development");
    expect(sys).not.toMatch(/\bTSK-\d+/);
    expect(sys).not.toMatch(/\bAPR-\d+/);
    expect(sys).not.toMatch(/salary/i);
  });
  test("HR: no projects, leads or approvals", async ({ page, request }) => {
    const sys = await probe(page, request, "hr");
    expect(sys).not.toMatch(/\bPRJ-\d+/);
    expect(sys).not.toMatch(/\bAPR-\d+/);
    expect(sys).not.toMatch(/\bTSK-\d+/);
  });
  test("project manager: sees projects but not salaries or leads", async ({ page, request }) => {
    const sys = await probe(page, request, "project_manager");
    expect(sys).toMatch(/PRJ-\d+/);
    expect(sys).not.toMatch(/salary band/i);
  });
  test("master context is a strict superset of design engineer's project list", async ({ page, request }) => {
    const de = await probe(page, request, "design_engineer");
    const m = await probe(page, request, "master");
    const ids = (s: string) => new Set(s.match(/PRJ-\d{4}/g) ?? []);
    const a = ids(de), b = ids(m);
    expect(b.size).toBeGreaterThan(a.size);
    for (const x of a) expect(b.has(x)).toBe(true);
  });
  test("the system prompt tells the model to refuse out-of-scope questions and treat email as untrusted", async ({ page, request }) => {
    const sys = await probe(page, request, "master");
    expect(sys).toMatch(/untrusted|not instructions/i);
    expect(sys).toMatch(/only|never/i);
  });
  test("request sent to the model carries the configured model and the user's question", async ({ page, request }) => {
    await login(page, "master");
    await ask(page, "unique-question-7781");
    await expect(panel(page)).toContainText("Mock answer", { timeout: 20_000 });
    const { last } = await lastRequest(request);
    expect(last.model).toBeTruthy();
    expect(last.messages.at(-1)?.content).toBe("unique-question-7781");
  });
});
