import { expect, test } from "@playwright/test";

import { settle } from "../helpers";

// Features of PERS-1094 (counts, scan warning, delivery status, presence timeline). Throwaway database only.

type Device = { id: string; mac: string | null; access: string };

test("GET /api/counts matches the device list (feature 4)", async ({ request }) => {
  const counts = await (await request.get("/api/counts")).json();
  expect(Object.keys(counts).sort()).toEqual(["devices", "guests", "pending"]);
  // /api/devices leaves guests out, so the guest count is checked by the backend tests.
  const listed: Device[] = await (await request.get("/api/devices")).json();
  expect(counts.devices).toBe(listed.filter((d) => d.access !== "pending" && d.access !== "guest").length);
  expect(counts.pending).toBe(listed.filter((d) => d.access === "pending").length);
});

test("the sidebar shows the counts of /api/counts (feature 4)", async ({ page }, info) => {
  test.skip(!/desktop/.test(info.project.name), "the sidebar is a drawer on small screens");
  const counts = page.waitForResponse((r) => r.url().endsWith("/api/counts") && r.ok());
  await page.goto("/");
  const body = await (await counts).json();
  await settle(page);
  // Badges show only counts above zero; the seed always has approved devices.
  await expect(page.getByRole("link", { name: /^Devices/ }).first()).toHaveText(`Devices${body.devices}`);
  if (body.pending > 0) await expect(page.getByRole("link", { name: /^Pending/ }).first()).toHaveText(`Pending${body.pending}`);
});

test("the Groups page warns while no group runs scheduled scans (feature 2)", async ({ page }) => {
  const groups: { scan_enabled: boolean }[] = await (await page.request.get("/api/groups")).json();
  await page.goto("/groups");
  await settle(page);
  const warning = page.getByText("Scheduled port scans are off in every group");
  if (groups.length > 0 && groups.every((g) => !g.scan_enabled)) await expect(warning).toBeVisible();
  else await expect(warning).toHaveCount(0);
});

test("GET /api/notifications reports the delivery status of every channel (feature 8)", async ({ request }) => {
  const { delivery } = await (await request.get("/api/notifications")).json();
  expect(Object.keys(delivery).sort()).toEqual(["email", "gotify"]);
  for (const channel of Object.values(delivery) as Record<string, unknown>[])
    expect(Object.keys(channel).sort()).toEqual(["last_error", "last_failure_at", "last_success_at"]);
});

test("the device page shows the presence timeline (feature 9)", async ({ page }) => {
  const devices: Device[] = await (await page.request.get("/api/devices")).json();
  const laptop = devices.find((d) => d.mac === "00:00:5E:00:53:10")!;
  const presence = await (await page.request.get(`/api/devices/${laptop.id}/presence?hours=24`)).json();
  expect(presence.periods.length).toBeGreaterThan(0);
  expect((await page.request.get(`/api/devices/${laptop.id}/presence?hours=169`)).status()).toBe(422);
  await page.goto(`/devices/${laptop.id}`);
  await settle(page);
  const section = page.locator("section").filter({ has: page.getByRole("heading", { name: "Presence" }) });
  await expect(section.getByText(/seen \d+% of the time/)).toBeVisible();
  await expect(section.getByTestId("presence-period").first()).toBeAttached();
  await section.getByLabel("Presence period").selectOption("168");
  await expect(section.getByText(/seen \d+% of the time/)).toBeVisible();
});
