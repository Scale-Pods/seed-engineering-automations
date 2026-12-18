import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

// Two copies of the production build: one with a (mock) key, one with no key.
const tmp = path.join(os.tmpdir(), "seed-e2e");
if (!process.env.TEST_WORKER_INDEX) fs.rmSync(tmp, { recursive: true, force: true }); // fresh data every run (config is re-read by workers, hence the guard)
const base = { NEXT_TEST_WASM_DIR: "./node_modules/@next/swc-wasm-nodejs", SESSION_SECRET: "e2e-secret-e2e-secret-e2e-secret-00", NODE_ENV: "production" };

export default defineConfig({
  testDir: "./tests",
  timeout: 45_000,
  expect: { timeout: 8_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"], ["json", { outputFile: "test-results/report.json" }]],
  use: { baseURL: "http://127.0.0.1:3100", trace: "retain-on-failure", screenshot: "only-on-failure" },
  webServer: [
    { command: "node tests/mock-anthropic.mjs", url: "http://127.0.0.1:4010/__last", reuseExistingServer: true, timeout: 20_000 },
    { command: "npx next start -p 3100 -H 127.0.0.1", url: "http://127.0.0.1:3100", timeout: 60_000, reuseExistingServer: false,
      env: { ...base, SEED_DATA_DIR: path.join(tmp, "a"), ANTHROPIC_API_KEY: "test-key", ANTHROPIC_BASE_URL: "http://127.0.0.1:4010" } },
    { command: "npx next start -p 3101 -H 127.0.0.1", url: "http://127.0.0.1:3101", timeout: 60_000, reuseExistingServer: false,
      env: { ...base, SEED_DATA_DIR: path.join(tmp, "b"), ANTHROPIC_API_KEY: "" } },
  ],
  projects: [
    { name: "chrome", testIgnore: /browsers\.spec\.ts/, use: { ...devices["Desktop Chrome"], channel: "chrome" } },
    { name: "edge", testMatch: /browsers\.spec\.ts/, use: { ...devices["Desktop Edge"], channel: "msedge" } },
  ],
});
