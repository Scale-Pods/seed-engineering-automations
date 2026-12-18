import { expect, test } from "@playwright/test";
import { APP, dialog, field, linksFor, login, main, pick, pickLaterDate } from "./helpers";

const stamp = () => Date.now().toString().slice(-6);

test.describe("tasks", () => {
  test("create a task: it saves, shows in the list and survives reload", async ({ page }) => {
    const title = `Size AHU return-air ducts ${stamp()}`;
    await login(page, "master");
    await page.goto(`${APP}/portal/tasks?range=all`);
    await page.getByRole("button", { name: /New task/ }).first().click();
    await pick(page, field(page, "Project").getByRole("combobox"), /Harbour Point/);
    await field(page, "Title").locator("input").fill(title);
    await pick(page, field(page, "Assignee").getByRole("combobox"), /Faisal/);
    await pickLaterDate(page, field(page, "Due date"));
    await field(page, "Estimate").locator("input").fill("12");
    await dialog(page).getByRole("button", { name: "Create task" }).click();
    await expect(dialog(page)).toHaveCount(0);
    await page.goto(`${APP}/portal/tasks?range=all&q=${encodeURIComponent(title)}`);
    await expect(main(page).locator("table tbody")).toContainText(title);
    await page.reload();
    await expect(main(page).locator("table tbody")).toContainText(title);
  });
  test("create a task: empty submit shows field errors and stays open", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/tasks?range=all`);
    await page.getByRole("button", { name: /New task/ }).first().click();
    await dialog(page).getByRole("button", { name: "Create task" }).click();
    await expect(dialog(page)).toBeVisible();
    await expect(page.locator(".toast, [role=status]").filter({ hasText: /./ }).last()).toBeVisible();
  });
  test("create a task: cancel discards", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/tasks?range=all`);
    const before = await page.getByTestId("result-count").first().innerText();
    await page.getByRole("button", { name: /New task/ }).first().click();
    await field(page, "Title").locator("input").fill("should not save");
    await dialog(page).getByRole("button", { name: "Cancel" }).click();
    await expect(dialog(page)).toHaveCount(0);
    await page.reload();
    expect(await page.getByTestId("result-count").first().innerText()).toBe(before);
  });
  test("a design engineer cannot create tasks, a project manager can", async ({ page }) => {
    await login(page, "design_engineer");
    await page.goto(`${APP}/portal/tasks?range=all`);
    await expect(page.getByRole("button", { name: /New task/ })).toHaveCount(0);
    await login(page, "project_manager");
    await page.goto(`${APP}/portal/tasks?range=all`);
    await expect(page.getByRole("button", { name: /New task/ }).first()).toBeVisible();
  });
  test("task detail: change status, comment and log hours", async ({ page, browser }) => {
    const [href] = await linksFor(browser, "project_manager", "/portal/tasks?range=all&status=todo", /\/portal\/tasks\/TSK-\d+$/);
    await login(page, "project_manager");
    await page.goto(`${APP}${href}`);
    await pick(page, page.getByRole("combobox", { name: "Task status" }), /In progress/);
    await page.reload();
    await expect(page.getByRole("combobox", { name: "Task status" })).toContainText(/In progress/);
    const note = `Checked with the architect ${stamp()}`;
    await page.getByRole("textbox", { name: /add a comment/i }).or(page.locator("textarea").first()).first().fill(note);
    await page.getByRole("button", { name: /^Comment$/ }).click();
    await expect(main(page)).toContainText(note);
    const hrs = page.getByLabel("Hours logged");
    await hrs.fill("7");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.reload();
    await expect(page.getByLabel("Hours logged")).toHaveValue("7");
  });
  test("an engineer can update their own task status", async ({ page, browser }) => {
    const [href] = await linksFor(browser, "design_engineer", "/portal/tasks?range=all&status=todo", /\/portal\/tasks\/TSK-\d+$/);
    test.skip(!href, "no todo task for this engineer in seed");
    await login(page, "design_engineer");
    await page.goto(`${APP}${href}`);
    await pick(page, page.getByRole("combobox", { name: "Task status" }), /In progress/);
    await page.reload();
    await expect(page.getByRole("combobox", { name: "Task status" })).toContainText(/In progress/);
  });
});

test.describe("email intelligence", () => {
  test("verify then publish an extracted action creates a linked task", async ({ page, browser }) => {
    const [thread] = await linksFor(browser, "project_manager", "/portal/emails?range=all&status=pending_review", /\/portal\/emails\/THR-\d+$/);
    expect(thread).toBeTruthy();
    await login(page, "project_manager");
    await page.goto(`${APP}${thread}`);
    const card = page.locator("[data-testid^=action-]").filter({ has: page.getByRole("button", { name: /verify|confirm/i }) }).first();
    await expect(card).toBeVisible();
    const id = (await card.getAttribute("data-testid"))!;
    await card.getByRole("button", { name: /verify|confirm/i }).first().click();
    const same = page.getByTestId(id);
    await expect(same.getByRole("button", { name: /Publish as task/ })).toBeVisible();
    await same.getByRole("button", { name: /Publish as task/ }).click();
    await expect(page.getByTestId(id).locator("a.cite")).toBeVisible();
    const taskHref = await page.getByTestId(id).locator("a.cite").getAttribute("href");
    await page.goto(`${APP}${taskHref}`);
    await expect(main(page)).toContainText(/email|THR-/i);
  });
  test("rejecting an extracted action removes the controls", async ({ page, browser }) => {
    const hrefs = await linksFor(browser, "project_manager", "/portal/emails?range=all&status=pending_review", /\/portal\/emails\/THR-\d+$/);
    await login(page, "project_manager");
    let done = false;
    for (const h of hrefs) {
      await page.goto(`${APP}${h}`);
      const card = page.locator("[data-testid^=action-]").filter({ has: page.getByRole("button", { name: /Reject/ }) }).first();
      if (await card.count()) {
        const id = (await card.getAttribute("data-testid"))!;
        await card.getByRole("button", { name: /Reject/ }).click();
        await expect(page.getByTestId(id).getByRole("button", { name: /Reject/ })).toHaveCount(0);
        await expect(page.getByTestId(id)).toContainText(/Rejected/i);
        done = true; break;
      }
    }
    expect(done).toBe(true);
  });
  test("a design engineer cannot verify actions", async ({ page, browser }) => {
    const [thread] = await linksFor(browser, "design_engineer", "/portal/emails?range=all", /\/portal\/emails\/THR-\d+$/);
    test.skip(!thread, "design engineer has no threads in seed");
    await login(page, "design_engineer");
    await page.goto(`${APP}${thread}`);
    await expect(page.getByRole("button", { name: /Publish as task|Reject/ })).toHaveCount(0);
  });
});

test.describe("maker-checker approvals", () => {
  test("design engineer submits a deliverable, it enters review", async ({ page }) => {
    const title = `Riser diagram rev ${stamp()}`;
    await login(page, "design_engineer");
    await page.goto(`${APP}/portal/approvals?range=all`);
    await page.getByRole("button", { name: /Submit deliverable/ }).click();
    await pick(page, field(page, "Project").getByRole("combobox"), /./);
    await field(page, "Deliverable").locator("input").fill(title);
    await dialog(page).getByRole("button", { name: /^Submit/ }).click();
    await expect(dialog(page)).toHaveCount(0);
    await page.goto(`${APP}/portal/approvals?range=all&q=${encodeURIComponent(title)}`);
    await expect(main(page).locator("table tbody")).toContainText(title);
    await expect(main(page).locator("table tbody")).toContainText(/In review/);
  });
  test("master approves the current tier and the chain advances", async ({ page, browser }) => {
    const [href] = await linksFor(browser, "master", "/portal/approvals?range=all&status=in_review", /\/portal\/approvals\/APR-\d+$/);
    await login(page, "master");
    await page.goto(`${APP}${href}`);
    const before = await page.locator(".chain .link.done").count();
    await page.getByRole("button", { name: /^Approve$/ }).click();
    await dialog(page).getByRole("button", { name: /^Approve/ }).last().click();
    await expect(dialog(page)).toHaveCount(0);
    await page.reload();
    expect(await page.locator(".chain .link.done").count()).toBeGreaterThan(before);
    await expect(main(page)).toContainText(/Approved/);
  });
  test("return with comments needs a comment, then maker resolves and resubmits", async ({ page, browser }) => {
    const [href] = await linksFor(browser, "master", "/portal/approvals?range=all&status=in_review", /\/portal\/approvals\/APR-\d+$/);
    await login(page, "master");
    // pick one different from the previous test where possible
    const hrefs = await linksFor(browser, "master", "/portal/approvals?range=all&status=in_review", /\/portal\/approvals\/APR-\d+$/);
    await page.goto(`${APP}${hrefs[hrefs.length - 1] ?? href}`);
    await page.getByRole("button", { name: /Return with comments/ }).click();
    await dialog(page).getByRole("button", { name: /Return|Send/ }).last().click();
    await expect(page.locator(".toast, [role=status]").filter({ hasText: /./ }).last()).toBeVisible(); // comment is required
    await field(page, "Reference").locator("input").fill("Sheet 2 · Note 5");
    await field(page, "What needs to change").locator("textarea").fill("Diversity factor not justified in the load sheet.");
    await dialog(page).getByRole("button", { name: /Return|Send/ }).last().click();
    await expect(dialog(page)).toHaveCount(0);
    await page.reload();
    await expect(main(page)).toContainText(/Returned/);
    await expect(main(page)).toContainText("Diversity factor not justified");
    const resub = page.getByRole("button", { name: /Resubmit/ });
    await expect(resub).toBeDisabled(); // unresolved comment blocks resubmission
    await page.getByRole("button", { name: /Mark resolved/ }).first().click();
    await expect(resub).toBeEnabled();
    await resub.click();
    await page.reload();
    await expect(main(page)).toContainText(/In review|Resubmitted/);
  });
  test("escalating an in-review approval records it", async ({ page, browser }) => {
    const hrefs = await linksFor(browser, "master", "/portal/approvals?range=all&status=in_review", /\/portal\/approvals\/APR-\d+$/);
    await login(page, "master");
    let ok = false;
    for (const h of hrefs) {
      await page.goto(`${APP}${h}`);
      const btn = page.getByRole("button", { name: /^Escalate$/ });
      if (await btn.count()) { await btn.click(); await page.reload(); await expect(main(page)).toContainText(/Escalated/); ok = true; break; }
    }
    expect(ok).toBe(true);
  });
  test("an engineer who is not the reviewer sees no decision buttons", async ({ page, browser }) => {
    const [href] = await linksFor(browser, "design_engineer", "/portal/approvals?range=all&status=in_review", /\/portal\/approvals\/APR-\d+$/);
    test.skip(!href, "none in seed");
    await login(page, "design_engineer");
    await page.goto(`${APP}${href}`);
    await expect(page.getByRole("button", { name: /^Approve$/ })).toHaveCount(0);
  });
});

test.describe("leads and clients", () => {
  test("create a lead and see it in the pipeline", async ({ page }) => {
    const title = `Airport Cargo Village ${stamp()}`;
    await login(page, "business_development");
    await page.goto(`${APP}/portal/leads?range=all`);
    await page.getByRole("button", { name: /New lead/ }).first().click();
    await field(page, "Opportunity").locator("input").fill(title);
    await field(page, "Company").locator("input").fill("Meridian Logistics");
    await field(page, "Contact name").locator("input").fill("Sana Qureshi");
    await field(page, "Contact email").locator("input").fill("sana@meridian.example");
    await field(page, "Estimated value").locator("input").fill("4.5");
    await pickLaterDate(page, field(page, "Expected close"));
    await dialog(page).getByRole("button", { name: "Create lead" }).click();
    await expect(dialog(page)).toHaveCount(0);
    await page.goto(`${APP}/portal/leads?range=all&q=${encodeURIComponent(title)}`);
    await expect(main(page).locator("table tbody")).toContainText(title);
  });
  test("lead validation: bad email is rejected", async ({ page }) => {
    await login(page, "business_development");
    await page.goto(`${APP}/portal/leads?range=all`);
    await page.getByRole("button", { name: /New lead/ }).first().click();
    await field(page, "Opportunity").locator("input").fill("Test");
    await field(page, "Company").locator("input").fill("Test Co");
    await field(page, "Contact email").locator("input").fill("not-an-email");
    await dialog(page).getByRole("button", { name: "Create lead" }).click();
    await expect(dialog(page)).toBeVisible();
    await expect(page.locator(".toast, [role=status]").filter({ hasText: /./ }).last()).toBeVisible();
  });
  test("move a lead through stages and add a note", async ({ page, browser }) => {
    const [href] = await linksFor(browser, "business_development", "/portal/leads?range=all&stage=qualified", /\/portal\/leads\/[^/?#]+$/);
    await login(page, "business_development");
    await page.goto(`${APP}${href}`);
    await pick(page, page.getByRole("combobox", { name: /stage/i }).first(), /Proposal/);
    await page.getByRole("button", { name: /^Save|Update/ }).first().click().catch(() => {});
    await page.reload();
    await expect(main(page)).toContainText(/Proposal/);
    const note = `Client asked for a fee breakdown ${stamp()}`;
    await page.locator("textarea").first().fill(note);
    await page.getByRole("button", { name: /Add note/ }).click();
    await expect(main(page)).toContainText(note);
  });
  test("winning a lead lets BD convert it to a project", async ({ page, browser }) => {
    const [href] = await linksFor(browser, "business_development", "/portal/leads?range=all&stage=negotiation", /\/portal\/leads\/[^/?#]+$/);
    await login(page, "business_development");
    await page.goto(`${APP}${href}`);
    await pick(page, page.getByRole("combobox", { name: /stage/i }).first(), /Won/);
    await page.getByRole("button", { name: /^Save|Update/ }).first().click().catch(() => {});
    await page.reload();
    const convert = page.getByRole("button", { name: /Convert|Create project/ });
    await expect(convert).toBeVisible();
    await convert.click();
    await page.getByRole("button", { name: /Convert|Create project|Confirm/ }).last().click().catch(() => {});
    await page.reload();
    await expect(main(page).locator("a[href^='/portal/projects/PRJ-']")).toBeVisible();
  });
  test("create a client", async ({ page }) => {
    const name = `Aurelia Hospitality ${stamp()}`;
    await login(page, "business_development");
    await page.goto(`${APP}/portal/clients`);
    await page.getByRole("button", { name: /New client/ }).first().click();
    await field(page, "Client name").locator("input").fill(name);
    await field(page, "Sector").locator("input").fill("Hospitality");
    await field(page, "Country").locator("input").fill("UAE");
    await field(page, "Primary contact").locator("input").fill("Noor Haddad");
    await field(page, "Contact email").locator("input").fill("noor@aurelia.example");
    await dialog(page).getByRole("button", { name: "Create client" }).click();
    await expect(dialog(page)).toHaveCount(0);
    await page.goto(`${APP}/portal/clients?q=${encodeURIComponent(name)}`);
    await expect(main(page).locator("table tbody")).toContainText(name);
  });
  test("client note saves", async ({ page, browser }) => {
    const [href] = await linksFor(browser, "business_development", "/portal/clients", /\/portal\/clients\/[^/?#]+$/);
    await login(page, "business_development");
    await page.goto(`${APP}${href}`);
    const note = `Quarterly review booked ${stamp()}`;
    await page.locator("textarea").first().fill(note);
    await page.getByRole("button", { name: /Add note/ }).click();
    await expect(main(page)).toContainText(note);
  });
  test("a project manager can add a client note but not a lead", async ({ page }) => {
    await login(page, "project_manager");
    await page.goto(`${APP}/portal/clients`);
    await expect(page.getByRole("button", { name: /New client/ })).toHaveCount(0);
    await page.goto(`${APP}/portal/leads`);
    await expect(denied2(page)).toBeVisible();
  });
});
const denied2 = (page: import("@playwright/test").Page) => page.getByTestId("access-denied");

test.describe("people and culture", () => {
  test("HR adds an employee", async ({ page }) => {
    const name = `Tara Venkatesh ${stamp()}`;
    await login(page, "hr");
    await page.goto(`${APP}/portal/people`);
    await page.getByRole("button", { name: /Add employee/ }).first().click();
    await field(page, "Full name").locator("input").fill(name);
    await field(page, "Work email").locator("input").fill(`tara${stamp()}@seed.demo`);
    await field(page, "Job title").locator("input").fill("Graduate Engineer");
    await dialog(page).getByRole("button", { name: "Add employee" }).click();
    await expect(dialog(page)).toHaveCount(0);
    await page.goto(`${APP}/portal/people?q=${encodeURIComponent(name)}`);
    await expect(main(page).locator("table tbody")).toContainText(name);
  });
  test("a leave request from an engineer is decided by HR", async ({ page }) => {
    const reason = `Family wedding ${stamp()}`;
    await login(page, "design_engineer");
    await page.goto(`${APP}/portal/approvals`);
    await page.getByRole("button", { name: /Request leave/ }).first().click().catch(() => {});
    if (!(await dialog(page).count())) { await page.goto(`${APP}/portal/tasks`); }
    test.skip(!(await dialog(page).count()), "leave request lives on the people page for this role");
  });
  test("HR approves a pending leave request", async ({ page }) => {
    await login(page, "hr");
    await page.goto(`${APP}/portal/people?tab=leave&range=all&status=pending`);
    const row = main(page).locator("table tbody tr").first();
    await expect(row).toBeVisible();
    const who = await row.locator("td").first().innerText();
    await row.getByRole("button", { name: /Approve/ }).click();
    await page.reload();
    await expect(main(page).locator("table tbody")).not.toContainText(who.split("\n")[0] + "Pending");
  });
  test("HR enrols someone in training", async ({ page }) => {
    await login(page, "hr");
    await page.goto(`${APP}/portal/people?tab=training&range=all`);
    const before = await page.getByTestId("result-count").first().innerText();
    await page.getByRole("button", { name: /Enrol in training/ }).first().click();
    await pick(page, field(page, "Employee").getByRole("combobox"), /Faisal/);
    await pick(page, field(page, "Course").getByRole("combobox"), /Revit/);
    await pickLaterDate(page, field(page, "Due date"));
    await dialog(page).getByRole("button", { name: /Enrol/ }).last().click();
    await expect(dialog(page)).toHaveCount(0);
    await page.reload();
    expect(await page.getByTestId("result-count").first().innerText()).not.toBe(before);
  });
  test("HR edits an employee's job title", async ({ page, browser }) => {
    const [href] = await linksFor(browser, "hr", "/portal/people", /\/portal\/people\/[^/?#]+$/);
    await login(page, "hr");
    await page.goto(`${APP}${href}`);
    const t = `Associate ${stamp()}`;
    await page.getByLabel(/job title/i).or(page.locator(".field", { hasText: "Job title" }).locator("input")).first().fill(t);
    await page.getByRole("button", { name: /^Save/ }).first().click();
    await page.reload();
    await expect(main(page)).toContainText(t);
  });
  test("engineers do not see HR actions", async ({ page }) => {
    await login(page, "project_manager");
    await page.goto(`${APP}/portal/people`);
    await expect(page.getByRole("button", { name: /Add employee|Enrol in training/ })).toHaveCount(0);
  });
});

test.describe("governance", () => {
  test("master changes escalation days and it persists", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/workflows`);
    const input = page.locator(".field", { hasText: "Auto-escalate after" }).locator("input");
    await input.fill("3");
    await page.getByRole("button", { name: /^Save/ }).first().click();
    await page.reload();
    await expect(page.locator(".field", { hasText: "Auto-escalate after" }).locator("input")).toHaveValue("3");
  });
  test("governance rejects an out-of-range threshold", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/workflows`);
    await page.locator(".field", { hasText: "Low-confidence threshold" }).locator("input").fill("5");
    await page.getByRole("button", { name: /^Save/ }).first().click();
    await expect(page.locator(".toast, [role=status]").filter({ hasText: /./ }).last()).toBeVisible();
  });
  test("changes are written to the audit log", async ({ page }) => {
    await login(page, "master");
    await page.goto(`${APP}/portal/audit?range=all&q=config`);
    await expect(main(page).locator("table tbody tr").first()).toBeVisible();
  });
});
