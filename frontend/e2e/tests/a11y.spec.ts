import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { settle } from "../helpers";

// WCAG 2.1 AA with axe on every page, every viewport, in both themes the user can pick.
const PAGES = ["/", "/map", "/devices", "/pending", "/guests", "/ip-plan", "/groups", "/events", "/settings", "/notifications"];
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

async function violations(page: Page) {
  const result = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  return result.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
}

for (const theme of ["light", "dark"] as const) {
  test.describe(`${theme} theme`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((t) => window.localStorage.setItem("janus.theme", t), theme);
    });

    for (const path of PAGES) {
      test(`axe finds no WCAG 2.1 AA violation on ${path}`, async ({ page }) => {
        await page.goto(path);
        await settle(page);
        expect(await violations(page)).toEqual([]);
      });
    }

    test("axe finds no WCAG 2.1 AA violation on a device page", async ({ page }) => {
      const devices = await (await page.request.get("/api/devices")).json();
      await page.goto(`/devices/${devices[0].id}`);
      await settle(page);
      expect(await violations(page)).toEqual([]);
    });
  });
}

test("axe finds no WCAG 2.1 AA violation on the login page", async ({ browser }) => {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  expect(await violations(page)).toEqual([]);
  await context.close();
});

test("a skip link moves keyboard focus to the main content", async ({ page }) => {
  await page.goto("/devices");
  await settle(page);
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(page.locator("main#content")).toBeFocused();
});
