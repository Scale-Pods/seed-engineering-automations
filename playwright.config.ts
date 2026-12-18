import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

const tmp = path.join(os.tmpdir(), "seed-e2e");
if (!process.env.TEST_WORKER_INDEX) fs.rmSync(tmp, { recursive: true, force: true }); // fresh data each run
const base = { NEXT_TEST_WASM_DIR: "./node_modules/@next/swc-wasm-nodejs", SESSION_SECRET: "e2e-secret-e2e-secret-e2e-secret-00" };

export default defineConfig({
  testDir: "./tests",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: "http://127.0.0.1:3100" },
  webServer: [
    { command: "node tests/mock-anthropic.mjs", url: "http://127.0.0.1:4010/__log", reuseExistingServer: true },
    { command: "npx next start -p 3100 -H 127.0.0.1", url: "http://127.0.0.1:3100", timeout: 90_000, reuseExistingServer: false,
      env: { ...base, SEED_DATA_DIR: path.join(tmp, "a"), ANTHROPIC_API_KEY: "test-key", ANTHROPIC_MODEL: "claude-sonnet-5-5", ANTHROPIC_BASE_URL: "http://127.0.0.1:4010" } },
    { command: "npx next start -p 3101 -H 127.0.0.1", url: "http://127.0.0.1:3101", timeout: 90_000, reuseExistingServer: false,
      env: { ...base, SEED_DATA_DIR: path.join(tmp, "b"), ANTHROPIC_API_KEY: "" } },
  ],
  projects: [{ name: "chrome", use: { ...devices["Desktop Chrome"], channel: "chrome" } }],
});
