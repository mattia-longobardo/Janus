import { defineConfig, devices } from "@playwright/test";

// The suite runs against a throwaway instance started by e2e/start-local.sh (no network provider configured).
const baseURL = process.env.E2E_BASE_URL ?? "http://127.0.0.1:13000";

const chrome = devices["Desktop Chrome"];
export default defineConfig({
  testDir: "e2e/tests",
  outputDir: "e2e/results",
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"], ["json", { outputFile: "e2e/results/report.json" }]],
  use: { baseURL, trace: "retain-on-failure", screenshot: "only-on-failure", storageState: "e2e/.auth/admin.json" },
  globalSetup: "./e2e/global-setup.ts",
  projects: [
    { name: "desktop-1440", use: { ...chrome, viewport: { width: 1440, height: 900 } } },
    { name: "desktop-1280", use: { ...chrome, viewport: { width: 1280, height: 800 } } },
    { name: "tablet-768", use: { ...chrome, viewport: { width: 768, height: 1024 }, hasTouch: true } },
    { name: "mobile-390", use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 }, userAgent: devices["iPhone 14"].userAgent } },
    { name: "mobile-360", use: { ...devices["Galaxy S9+"], viewport: { width: 360, height: 800 } } },
  ],
});
