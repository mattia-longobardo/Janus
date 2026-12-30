import { expect, test, type Page, type TestInfo } from "@playwright/test";

import { overflow, settle, shot, smallTargets, watch } from "../helpers";

// Every page of the app, on every viewport: renders, no console errors, no failed requests, no horizontal overflow
// (bug #4) and no touch target smaller than 24x24 px (bug #12, WCAG 2.2 2.5.8).
const PAGES = ["/", "/map", "/devices", "/pending", "/guests", "/ip-plan", "/groups", "/events", "/settings", "/notifications"];

async function check(page: Page, info: TestInfo, name: string, problems: string[]) {
  await shot(page, info, name);
  const o = await overflow(page);
  const small = await smallTargets(page);
  expect(problems, problems.join("\n")).toEqual([]);
  expect(o.overflowing, `horizontal overflow ${o.scroll}px > ${o.width}px: ${o.offenders.join(", ")}`).toBe(false);
  expect(small, `touch targets under 24 px: ${small.join("; ")}`).toEqual([]);
}

for (const path of PAGES) {
  test(`page ${path} renders cleanly`, async ({ page }, info) => {
    const problems = watch(page);
    await page.goto(path);
    await settle(page);
    await check(page, info, `page${path.replace(/\//g, "_") || "_root"}`, problems);
  });
}

test("device detail page renders cleanly", async ({ page }, info) => {
  const problems = watch(page);
  const devices = await (await page.request.get("/api/devices")).json();
  await page.goto(`/devices/${devices[0].id}`);
  await settle(page);
  await expect(page.getByText(devices[0].name).first()).toBeVisible();
  await check(page, info, "page_device_detail", problems);
});

test("navigation reaches every menu entry", async ({ page }, info) => {
  await page.goto("/");
  await settle(page);
  const mobile = (page.viewportSize()?.width ?? 1440) < 1024;
  for (const label of ["Devices", "Pending", "IP plan", "Groups", "Event log", "Settings", "Overview"]) {
    if (mobile) {
      await page.getByRole("button", { name: "Open menu", exact: true }).click();
    }
    const link = page.locator("nav").first().getByRole("link", { name: new RegExp(`^${label}`) });
    const href = await link.getAttribute("href");
    await link.click();
    await expect(page).toHaveURL(new RegExp(`${href === "/" ? "/$" : href}$`));
    // On mobile the drawer must close after navigating.
    if (mobile) await expect(page.getByRole("button", { name: "Open menu", exact: true })).toBeInViewport();
  }
  await shot(page, info, "nav_done");
});
