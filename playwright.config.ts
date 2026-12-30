import { defineConfig } from "@playwright/test";
import { findBrowser } from "./scripts/browser.mjs";

const browser = findBrowser();
if (process.env["TEST_WORKER_INDEX"] === undefined) process.stdout.write(`Browser: ${browser.name}\n`);

export default defineConfig({
  testDir: "tests/e2e",
  testIgnore: "**/build/**",
  outputDir: "tests/e2e/build/results",
  forbidOnly: Boolean(process.env["CI"]),
  fullyParallel: true,
  workers: 4,
  // A retry would hide a test that passes only sometimes.
  retries: 0,
  reporter: "list",
  timeout: 30_000,
  use: { launchOptions: { executablePath: browser.path }, trace: "retain-on-failure" },
});
