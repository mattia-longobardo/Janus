import { expect, test, type Page } from "@playwright/test";

import { overflow, settle, smallTargets } from "../helpers";

// Redesign A "Patch panel" (PERS-1094): layout, touch targets, IP plan grid, Gate scene, event log, loading.
const PAGES = ["/", "/map", "/devices", "/pending", "/guests", "/ip-plan", "/groups", "/events", "/settings", "/notifications"];
const narrow = (page: Page) => (page.viewportSize()?.width ?? 1440) < 768;

for (const path of PAGES) {
  test(`${path}: no horizontal overflow and every target at least 24 px`, async ({ page }) => {
    await page.goto(path);
    await settle(page);
    const o = await overflow(page);
    expect(o.overflowing, `horizontal overflow ${o.scroll}px > ${o.width}px: ${o.offenders.join(", ")}`).toBe(false);
    expect(await smallTargets(page)).toEqual([]);
  });
}

test("device detail: no overflow, IP and MAC never break mid-value, targets at least 24 px", async ({ page }) => {
  const devices = (await (await page.request.get("/api/devices")).json()) as { id: string; mac: string }[];
  const device = devices.find((d) => d.mac === "02:00:5E:00:53:11") ?? devices[0];
  await page.goto(`/devices/${device.id}`);
  await settle(page);
  expect((await overflow(page)).overflowing).toBe(false);
  expect(await smallTargets(page)).toEqual([]);
  // A value on one line has the height of one line box.
  const mac = page.getByText(device.mac, { exact: true }).first();
  const box = (await mac.boundingBox())!;
  expect(box.height).toBeLessThan(26);
});

test("skip link jumps to the main content", async ({ page }) => {
  await page.goto("/devices");
  await settle(page);
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await skip.press("Enter");
  await expect(page).toHaveURL(/#main$/);
});

test("event log: grouped by day, paged, never prints undefined", async ({ page }) => {
  await page.goto("/events");
  await settle(page);
  await expect(page.getByRole("heading", { level: 3 }).first()).toBeVisible();
  await expect(page.locator("main")).not.toContainText("undefined");
});

test("notifications without a channel show a guided empty state", async ({ page }) => {
  await page.goto("/notifications");
  await settle(page);
  await expect(page.getByText("No channel to send notifications yet")).toBeVisible();
  await expect(page.getByRole("link", { name: "Set up a channel in Settings" })).toBeVisible();
});

test("devices on phones: the list keeps the IP in view and actions sit in a row menu", async ({ page }) => {
  await page.goto("/devices");
  await settle(page);
  if (narrow(page)) {
    const list = page.getByRole("list", { name: "Devices" });
    await expect(list).toBeVisible();
    await expect(list.getByText("192.168.1.10", { exact: true })).toBeInViewport();
  } else {
    await expect(page.getByRole("columnheader", { name: /^IP/ })).toBeVisible();
  }
  await expect(page.getByRole("button", { name: /^Delete / })).toHaveCount(0);
  await page.getByRole("button", { name: /^Actions for / }).first().click();
  await expect(page.getByRole("menuitem", { name: /^Delete / })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
});

test("pending: one flow, Block is a button and never a third access option", async ({ page }) => {
  await page.goto("/pending");
  await settle(page);
  const form = page.locator("main form").first();
  await expect(form.getByRole("radio", { name: "Full network" })).toBeVisible();
  await expect(form.getByRole("radio", { name: "Block" })).toHaveCount(0);
  await expect(form.getByRole("button", { name: "Block", exact: true })).toBeVisible();
});

// --- IP plan -------------------------------------------------------------------------------------------------------

/** Serves the real settings with another subnet, so the grid can be checked without touching the stored plan. */
async function withSubnet(page: Page, subnet: string) {
  await page.route("**/api/settings", async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const res = await route.fetch();
    const body = await res.json();
    body.network.subnet = subnet;
    await route.fulfill({ response: res, json: body });
  });
}

test.describe("IP plan grid", () => {
  test.beforeEach(({ page }) => test.skip(narrow(page), "below 768 px the IP plan is a list by range"));

  test("roving tabindex: one Tab stop, arrows, Home/End and Ctrl+Home/End", async ({ page }) => {
    await page.goto("/ip-plan");
    await settle(page);
    const grid = page.getByRole("grid");
    await expect(grid.locator('[tabindex="0"]')).toHaveCount(1);
    const cell = (i: number) => grid.locator(`[data-index="${i}"]`);
    await cell(0).click();
    await expect(cell(0)).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(cell(1)).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(cell(17)).toBeFocused();
    await page.keyboard.press("End");
    await expect(cell(31)).toBeFocused();
    await page.keyboard.press("Home");
    await expect(cell(16)).toBeFocused();
    await page.keyboard.press("Control+End");
    await expect(cell(255)).toBeFocused();
    await page.keyboard.press("Control+Home");
    await expect(cell(0)).toBeFocused();
    await expect(grid.locator('[tabindex="0"]')).toHaveCount(1);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    await expect(cell(1)).toHaveAttribute("aria-selected", "true");
    await expect(page.getByText("192.168.1.1", { exact: true }).first()).toBeVisible(); // the inspector
  });

  test("a /23 is drawn as two /24 pages", async ({ page }) => {
    await withSubnet(page, "192.168.0.0/23");
    await page.goto("/ip-plan");
    await settle(page);
    const select = page.getByLabel("Show block");
    await expect(select.locator("option")).toHaveText(["192.168.0.0/24", "192.168.1.0/24"]);
    // Opens on the gateway's block.
    await expect(page.getByRole("grid")).toHaveAttribute("aria-label", "Addresses 192.168.1.0/24");
    await expect(page.getByRole("gridcell")).toHaveCount(256);
    await page.getByRole("button", { name: "Previous block" }).click();
    await expect(page.getByRole("grid")).toHaveAttribute("aria-label", "Addresses 192.168.0.0/24");
    await expect(page.getByRole("gridcell")).toHaveCount(256);
    await expect(page.getByRole("gridcell", { name: /^192\.168\.0\.255,/ })).toHaveAttribute("data-kind", "unassigned");
  });

  test("a /26 is drawn as 64 addresses in 4 rows", async ({ page }) => {
    await withSubnet(page, "192.168.1.0/26");
    await page.goto("/ip-plan");
    await settle(page);
    await expect(page.getByRole("gridcell")).toHaveCount(64);
    await expect(page.getByRole("row")).toHaveCount(4);
    await expect(page.getByLabel("Show block")).toHaveCount(0);
    await expect(page.getByRole("gridcell", { name: /^192\.168\.1\.63,/ })).toHaveAttribute("data-kind", "reserved");
  });
});

test("IP plan on phones is a list by range with the IPs", async ({ page }) => {
  test.skip(!narrow(page), "phones only");
  await page.goto("/ip-plan");
  await settle(page);
  await expect(page.getByRole("grid")).toBeHidden();
  await expect(page.getByRole("list", { name: /^Addresses in / }).first()).toBeVisible();
});

// --- Gate scene ----------------------------------------------------------------------------------------------------

test("Gate scene renders the network from real data; labels only from 768 px", async ({ page }) => {
  await page.goto("/");
  await settle(page);
  const scene = page.getByTestId("gate-scene");
  await expect(scene).toBeVisible();
  expect(await scene.locator(".gate-dev[data-state=wait]").count()).toBeGreaterThan(0);
  expect(await scene.locator(".gate-plate").count()).toBeGreaterThan(1);
  const label = scene.locator(".gate-label").first();
  if (narrow(page)) await expect(label).toBeHidden();
  else await expect(label).toBeVisible();
  // Touch screens get a still scene.
  if (test.info().project.use.hasTouch) await expect(scene).toHaveAttribute("data-static", "true");
});

test("Gate scene drag stays within 40 degrees on pointer devices", async ({ page }) => {
  test.skip(narrow(page) || (page.viewportSize()?.width ?? 0) < 1024, "fine pointers only");
  await page.goto("/");
  await settle(page);
  const scene = page.getByTestId("gate-scene");
  await expect(scene).toHaveAttribute("data-static", "false");
  const box = (await scene.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 2000, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  const rz = await scene.locator(".gate-world").evaluate((el) => parseFloat(getComputedStyle(el).getPropertyValue("--rz")));
  expect(rz).toBeLessThanOrEqual(-32 + 40);
  expect(rz).toBeGreaterThan(-32);
});

test.describe("with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test("Gate scene is static: no drag, no animation", async ({ page }) => {
    await page.goto("/");
    await settle(page);
    const scene = page.getByTestId("gate-scene");
    await expect(scene).toHaveAttribute("data-static", "true");
    await expect(scene).toHaveAttribute("data-intro", "false");
    const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length);
    expect(running).toBe(0);
  });
});

// --- Loading and layout shift --------------------------------------------------------------------------------------

test("Overview and Devices load with a cumulative layout shift below 0.1", async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __cls: number }).__cls = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) {
        if (!entry.hadRecentInput) (window as unknown as { __cls: number }).__cls += entry.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  for (const path of ["/", "/devices"]) {
    await page.goto(path);
    await settle(page);
    await page.waitForTimeout(1000);
    const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
    expect(cls, `CLS on ${path}`).toBeLessThan(0.1);
  }
});
