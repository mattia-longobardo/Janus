import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { settle } from "../helpers";

// WCAG 2.1 AA (axe) on every page, light and dark, on every viewport project (PERS-1094).
const PAGES = ["/", "/map", "/devices", "/pending", "/guests", "/ip-plan", "/groups", "/events", "/settings", "/notifications"];
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

async function audit(page: Page) {
  const result = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  return result.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.length}x ${v.nodes[0]?.target.join(" ")} ${v.help}`);
}

for (const scheme of ["light", "dark"] as const) {
  test.describe(`${scheme} theme`, () => {
    test.use({ colorScheme: scheme });

    for (const path of PAGES) {
      test(`axe: ${path} has no WCAG 2.1 AA violations`, async ({ page }) => {
        await page.goto(path);
        await settle(page);
        expect(await audit(page)).toEqual([]);
      });
    }

    test("axe: device detail has no WCAG 2.1 AA violations", async ({ page }) => {
      const devices = (await (await page.request.get("/api/devices")).json()) as { id: string }[];
      await page.goto(`/devices/${devices[0].id}`);
      await settle(page);
      expect(await audit(page)).toEqual([]);
    });
  });
}

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  test("axe: /login has no WCAG 2.1 AA violations", async ({ page }) => {
    await page.goto("/login");
    await settle(page);
    expect(await audit(page)).toEqual([]);
  });
});
