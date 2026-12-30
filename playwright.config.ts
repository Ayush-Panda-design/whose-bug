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
  // Every built site, each on its own port. It must be ours, so a server that is already there is an error.
  webServer: { command: "node scripts/serve.mjs", url: "http://localhost:9100/", reuseExistingServer: false },
  // Recording every test costs about 15 seconds. To look into a failure, add `--trace on`.
  use: { launchOptions: { executablePath: browser.path } },
});
