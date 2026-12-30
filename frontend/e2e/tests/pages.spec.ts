import { expect, test } from "@playwright/test";

import { overflow, settle, shot, smallTargets, watch } from "../helpers";

// Every page of the app, on every viewport: renders, no console errors, no failed requests, no horizontal overflow.
// Horizontal overflow found by this suite (PERS-1089), expected to fail until fixed.
const KNOWN_OVERFLOW: Record<string, string[]> = {
  "/guests": ["mobile-390", "mobile-360"], // guest table is wider than the screen, no scroll container
  "/settings": ["mobile-390", "mobile-360"], // OIDC callback URL in a <code> that does not wrap
  "/ip-plan": ["desktop-1280"], // ranges table spills 10 px out of the card
};

const PAGES = ["/", "/map", "/devices", "/pending", "/guests", "/ip-plan", "/groups", "/events", "/settings"];

for (const path of PAGES) {
  test(`page ${path} renders cleanly`, async ({ page }, info) => {
    // Known bug: the server render of /settings answers 500 (see flows.spec.ts); judged there, not here.
    const problems = watch(page, path === "/settings" ? [/\/settings$/, /status of 500/] : []);
    await page.goto(path);
    await settle(page);
    await shot(page, info, `page${path.replace(/\//g, "_") || "_root"}`);
    const o = await overflow(page);
    const small = await smallTargets(page);
    info.annotations.push({ type: "small-targets", description: `${small.length}: ${small.slice(0, 8).join("; ")}` });
    info.annotations.push({ type: "overflow", description: JSON.stringify(o) });
    expect(problems, problems.join("\n")).toEqual([]);
    test.fail(KNOWN_OVERFLOW[path]?.includes(info.project.name) ?? false, "known horizontal overflow");
    expect(o.overflowing, `horizontal overflow ${o.scroll}px > ${o.width}px: ${o.offenders.join(", ")}`).toBe(false);
  });
}

test("device detail page renders cleanly", async ({ page }, info) => {
  const problems = watch(page);
  const devices = await (await page.request.get("/api/devices")).json();
  await page.goto(`/devices/${devices[0].id}`);
  await settle(page);
  await expect(page.getByText(devices[0].name).first()).toBeVisible();
  await shot(page, info, "page_device_detail");
  const o = await overflow(page);
  expect(problems, problems.join("\n")).toEqual([]);
  expect(o.overflowing, `horizontal overflow ${o.scroll}px > ${o.width}px: ${o.offenders.join(", ")}`).toBe(false);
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
