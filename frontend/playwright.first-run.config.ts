import { defineConfig } from "@playwright/test";

import base from "./playwright.config";

// The first-run page, on an instance without users: E2E_FIRST_RUN=1 e2e/start-local.sh.
export default defineConfig({
  ...base,
  testDir: "e2e/first-run",
  use: { ...base.use, baseURL: process.env.E2E_BASE_URL ?? "http://127.0.0.1:13010", storageState: undefined },
  globalSetup: undefined,
});
