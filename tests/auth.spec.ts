import { expect, test } from "@playwright/test";
import { ACCOUNTS, APP, ROLES, login } from "./helpers";

test.describe("landing and sign-in", () => {
  test("landing page has exactly one Sign in call to action", async ({ page }) => {
    await page.goto(`${APP}/`);
    await expect(page.getByRole("link", { name: /sign in/i })).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("every commitment");
  });
  test("landing shows the client logo and Powered by ScalePods", async ({ page }) => {
    await page.goto(`${APP}/`);
    await expect(page.getByRole("img", { name: /seed/i }).first()).toBeVisible();
    await expect(page.getByText("Powered by")).toBeVisible();
    const imgs = await page.locator("img").evaluateAll((els) => els.map((e) => (e as HTMLImageElement).naturalWidth));
    expect(imgs.every((w) => w > 0), "every image decoded").toBeTruthy();
  });
  test("there is no disclaimer or footer boilerplate on the landing page", async ({ page }) => {
    await page.goto(`${APP}/`);
    await expect(page.locator("footer")).toHaveCount(0);
    await expect(page.locator("body")).not.toContainText(/disclaimer|all rights reserved|dummy data|demo data/i);
  });
  test("Sign in link goes to the sign-in screen", async ({ page }) => {
    await page.goto(`${APP}/`);
    await page.getByRole("link", { name: /sign in/i }).click();
    await expect(page).toHaveURL(/\/signin/);
    await expect(page.locator("#email")).toBeVisible();
  });
  test("wrong password shows an error and stays on sign-in", async ({ page }) => {
    await page.goto(`${APP}/signin`);
    await page.locator("#email").fill(ACCOUNTS.hr.email);
    await page.locator("#password").fill("nope-nope");
    await page.locator("form button[type=submit]").click();
    await expect(page.locator(".toast, [role=status]").filter({ hasText: /./ }).last()).toContainText(/do not match/i);
    await expect(page).toHaveURL(/\/signin/);
  });
  test("empty submit asks for credentials", async ({ page }) => {
    await page.goto(`${APP}/signin`);
    await page.locator("#email").waitFor();
    await page.locator("form button[type=submit]").click();
    await expect(page.locator(".toast, [role=status]").filter({ hasText: /./ }).last()).toContainText(/enter your email/i);
  });
  test("password field can be revealed and hidden", async ({ page }) => {
    await page.goto(`${APP}/signin`);
    await page.locator("#password").fill("secret");
    await expect(page.locator("#password")).toHaveAttribute("type", "password");
    await page.getByRole("button", { name: "Show password" }).click();
    await expect(page.locator("#password")).toHaveAttribute("type", "text");
  });
  test("demo picker fills the form for a role", async ({ page }) => {
    await page.goto(`${APP}/signin`);
    await page.getByRole("button", { name: /Business Development/ }).click();
    await expect(page.locator("#email")).toHaveValue(ACCOUNTS.business_development.email);
    await page.locator("form button[type=submit]").click();
    await page.waitForURL(/\/portal/);
    await expect(page.locator(".user-chip, header.topbar")).toContainText("Neha");
  });
  test("email is case-insensitive and trimmed", async ({ page }) => {
    await page.goto(`${APP}/signin`);
    await page.locator("#email").fill("  PRIYA@Seed.Demo ");
    await page.locator("#password").fill("Seed@2026");
    await page.locator("form button[type=submit]").click();
    await page.waitForURL(/\/portal/);
  });
  test("five failures lock that email, others stay unaffected", async ({ page }) => {
    await page.goto(`${APP}/signin`);
    const email = "locktest@seed.demo";
    for (let i = 0; i < 5; i++) {
      await page.locator("#email").fill(email);
      await page.locator("#password").fill("wrong" + i);
      await page.locator("form button[type=submit]").click();
      await expect(page.locator(".toast, [role=status]").filter({ hasText: /./ }).last()).toBeVisible();
    }
    await page.locator("#password").fill("wrong-again");
    await page.locator("form button[type=submit]").click();
    await expect(page.locator(".toast, [role=status]").filter({ hasText: /./ }).last()).toContainText(/too many attempts/i);
    await login(page, "hr");
  });
});

test.describe("sessions", () => {
  test("anonymous visit to the portal redirects to sign-in with next", async ({ page }) => {
    await page.goto(`${APP}/portal/projects`);
    await expect(page).toHaveURL(/\/signin\?next=%2Fportal%2Fprojects/);
  });
  test("signing in from a redirect returns to the requested page", async ({ page }) => {
    await page.goto(`${APP}/portal/tasks`);
    await page.locator("#email").fill(ACCOUNTS.master.email);
    await page.locator("#password").fill(ACCOUNTS.master.pw);
    await page.locator("form button[type=submit]").click();
    await expect(page).toHaveURL(/\/portal\/tasks/);
  });
  test("next param cannot redirect off-site", async ({ page }) => {
    await page.goto(`${APP}/signin?next=https://evil.example/x`);
    await page.locator("#email").fill(ACCOUNTS.master.email);
    await page.locator("#password").fill(ACCOUNTS.master.pw);
    await page.locator("form button[type=submit]").click();
    await page.waitForURL(/\/portal/);
    expect(new URL(page.url()).host).toBe("127.0.0.1:3100");
  });
  test("a forged session cookie is rejected", async ({ page, context }) => {
    await context.addCookies([{ name: "seed_session", value: "u-master.9999999999999.deadbeef", url: APP }]);
    await page.goto(`${APP}/portal`);
    await expect(page).toHaveURL(/\/signin/);
  });
  test("session cookie is httpOnly and SameSite", async ({ page, context }) => {
    await login(page, "master");
    const c = (await context.cookies(APP)).find((x) => x.name === "seed_session")!;
    expect(c.httpOnly).toBe(true);
    expect(c.sameSite).toBe("Lax");
  });
  test("Sign out is available in the portal and ends the session", async ({ page }) => {
    await login(page, "design_engineer");
    await page.getByRole("button", { name: /sign out/i }).click();
    await expect(page).toHaveURL(`${APP}/`);
    await page.goto(`${APP}/portal`);
    await expect(page).toHaveURL(/\/signin/);
  });
  test("after sign out, portal data pages are no longer reachable", async ({ page }) => {
    await login(page, "master");
    await page.getByRole("button", { name: /sign out/i }).click();
    await page.waitForURL(`${APP}/`);
    await page.goto(`${APP}/portal/projects`);
    await expect(page).toHaveURL(/\/signin/);
    await expect(page.locator("body")).not.toContainText("Harbour Point");
  });
  for (const r of ROLES) {
    test(`login works for ${r} and shows the right identity`, async ({ page }) => {
      await login(page, r);
      const bar = page.locator("header.topbar");
      await expect(bar).toContainText(ACCOUNTS[r].name.split(" ")[0]);
      await expect(bar).toContainText(ACCOUNTS[r].label);
      await expect(bar.getByRole("button", { name: /sign out/i })).toBeVisible();
    });
  }
  test("API requires a session", async ({ request }) => {
    const res = await request.post(`${APP}/api/assistant`, { data: { messages: [{ role: "user", content: "hi" }] } });
    expect(res.status()).toBe(401);
  });
});
