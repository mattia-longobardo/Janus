import { expect, test } from "@playwright/test";

import { settle } from "../helpers";

// Notifications is there only with a channel, and this instance has none.
const PAGES = ["/", "/map", "/devices", "/pending", "/guests", "/groups", "/ip-plan", "/events", "/settings"];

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

test("every page is reachable from the menu, or from the tab bar and More on a phone", async ({ page }) => {
  const reachable = async () => page.locator("nav a, main a").evaluateAll((els) => els.map((e) => new URL((e as HTMLAnchorElement).href).pathname));
  await page.goto("/events");
  await settle(page);
  const links = new Set(await page.locator("nav a").evaluateAll((els) => els.map((e) => new URL((e as HTMLAnchorElement).href).pathname)));
  if (page.viewportSize()!.width < 768) {
    await page.goto("/more");
    await settle(page);
    for (const path of await reachable()) links.add(path);
  }
  expect(PAGES.filter((p) => !links.has(p))).toEqual([]);
});

test("the language chosen in the interface stays after a reload", async ({ page }) => {
  await page.goto("/more");
  await settle(page);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.getByRole("main").getByRole("button", { name: "Italiano" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "it");
  await page.goto("/devices");
  await expect(page.locator("html")).toHaveAttribute("lang", "it");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Dispositivi");
});
