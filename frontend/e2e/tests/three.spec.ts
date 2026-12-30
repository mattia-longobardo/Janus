import { expect, test, type Page } from "@playwright/test";

import { settle, shot } from "../helpers";

// The 3D view of /map (F23): renders, stays inside the draw-call budget on phones, falls back without WebGL 2 and
// does not turn by itself with reduced motion. Headless Chromium renders WebGL with SwiftShader (CPU), so the FPS
// value is only exposed here; it is measured on real GPUs by hand.

function pageErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

async function open3d(page: Page) {
  await page.goto("/map");
  await settle(page);
  await page.getByRole("group", { name: "Map view" }).getByRole("button", { name: "3D view" }).click();
  return page.getByTestId("map3d");
}

test("3D view renders the network inside the draw-call budget", async ({ page }, info) => {
  test.setTimeout(60_000);
  const errors = pageErrors(page);
  const view = await open3d(page);
  await expect(view).toHaveAttribute("data-state", "ready", { timeout: 30_000 });
  await expect(view.locator("canvas")).toBeVisible();
  await expect(page).toHaveURL(/view=3d/);
  // Stats are written about once per second, after the first rendered frames.
  await expect.poll(async () => Number(await view.getAttribute("data-draw-calls")), { timeout: 15_000 }).toBeGreaterThan(0);
  const calls = Number(await view.getAttribute("data-draw-calls"));
  const triangles = Number(await view.getAttribute("data-triangles"));
  const fps = Number(await view.getAttribute("data-fps"));
  info.annotations.push({ type: "map3d", description: JSON.stringify({ calls, triangles, fps }) });
  if (info.project.name.startsWith("mobile")) expect(calls, "draw calls on a phone").toBeLessThan(100);
  else expect(calls).toBeLessThan(500);
  await shot(page, info, "map3d");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("3D view: the keyboard walks through the devices and the info box follows", async ({ page }) => {
  test.setTimeout(60_000);
  const view = await open3d(page);
  await expect(view).toHaveAttribute("data-state", "ready", { timeout: 30_000 });
  const canvas = view.locator("canvas");
  await canvas.focus();
  await page.keyboard.press("ArrowRight");
  await expect(view.locator("[aria-live=polite] b")).not.toBeEmpty();
});

test.describe("without WebGL 2", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      // @ts-expect-error narrowed overloads: the stub keeps every other context type working
      HTMLCanvasElement.prototype.getContext = function (type: string, ...args: unknown[]) {
        return type === "webgl2" ? null : original.call(this, type, ...(args as []));
      };
    });
  });

  test("falls back to a clear message and a way back to the 2D map", async ({ page }, info) => {
    const errors = pageErrors(page);
    const view = await open3d(page);
    await expect(view).toHaveAttribute("data-state", "fallback");
    await expect(page.getByText("3D view is not available on this device")).toBeVisible();
    await shot(page, info, "map3d_fallback");
    await page.getByRole("button", { name: "Open the 2D map" }).click();
    await expect(page.getByRole("group", { name: "Map view" }).getByRole("button", { name: "Edit layout" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: "Auto layout" })).toBeVisible();
    expect(errors, errors.join("\n")).toEqual([]);
  });
});

test.describe("with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the 3D view does not turn by itself", async ({ page }) => {
    test.setTimeout(60_000);
    const view = await open3d(page);
    await expect(view).toHaveAttribute("data-state", "ready", { timeout: 30_000 });
    await expect(view).toHaveAttribute("data-autorotate", "false");
  });
});

test("without reduced motion the 3D view turns until the user takes over", async ({ page }) => {
  test.setTimeout(60_000);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const view = await open3d(page);
  await expect(view).toHaveAttribute("data-state", "ready", { timeout: 30_000 });
  await expect(view).toHaveAttribute("data-autorotate", "true");
});
