// Captures real screens of the running app for the landing page (npm run build && npm start first).
// Usage: node scripts/capture.mjs [baseUrl]
import { chromium } from "@playwright/test";
import sharp from "sharp";
import fs from "node:fs";

const base = process.argv[2] ?? "http://127.0.0.1:3400";
const out = "public/shots";
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: "chrome" });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 });
const page = await ctx.newPage();

await page.goto(`${base}/signin`);
await page.locator("#email").fill("sanu@seed.demo");
await page.locator("#password").fill("Master@2026");
await page.locator("form button[type=submit]").click();
await page.waitForURL(/\/portal/);

async function shot(name, url, prep) {
  await page.goto(`${base}${url}`);
  await page.locator("main h1").first().waitFor();
  await page.waitForLoadState("networkidle");
  if (prep) await prep();
  await page.waitForTimeout(400);
  const png = await page.screenshot({ type: "png" });
  await sharp(png).resize({ width: 1800 }).webp({ quality: 82 }).toFile(`${out}/${name}.webp`);
  console.log("saved", name);
}

await shot("tower", "/portal");
await shot("approvals", "/portal/approvals?range=all");
const apr = await page.locator("main a[href^='/portal/approvals/APR-']").first().getAttribute("href");
await shot("approval-chain", apr);
await shot("emails", "/portal/emails?range=all&status=pending_review");
const thr = await page.locator("main a[href^='/portal/emails/THR-']").first().getAttribute("href");
await shot("email-thread", thr);
await shot("project", "/portal/projects/PRJ-2401?tab=lifecycle");
await shot("analytics", "/portal/analytics?range=90d");
await shot("leads", "/portal/leads?range=all&view=board");

// the assistant, answering for real
await page.goto(`${base}/portal`);
await page.locator("main h1").first().waitFor();
await page.getByRole("button", { name: /Open the Engineering Intelligence Assistant/ }).click();
const panel = page.getByTestId("assistant");
await panel.locator("textarea").fill("Which approvals are past due, and who are they waiting on?");
await panel.getByRole("button", { name: "Send question" }).click();
await panel.locator(".msg.ai").last().waitFor();
await page.waitForFunction(() => { const m = document.querySelectorAll("[data-testid=assistant] .msg.ai"); const t = m[m.length - 1]?.textContent ?? ""; return t.length > 80 && !document.querySelector("[data-testid=assistant] .spin"); }, null, { timeout: 90000 });
const answer = (await panel.locator(".msg.ai").last().innerText()).slice(0, 400);
console.log("assistant answered:", answer.replace(/\s+/g, " "));
await page.waitForTimeout(600);
await sharp(await page.screenshot({ type: "png" })).resize({ width: 1800 }).webp({ quality: 82 }).toFile(`${out}/assistant.webp`);
console.log("saved assistant");

await browser.close();
