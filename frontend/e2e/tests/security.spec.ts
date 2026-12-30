import { expect, test } from "@playwright/test";

import { VIEWER_STATE } from "../global-setup";
import { settle } from "../helpers";

// Security fixes of PERS-1094 (SEC-01..SEC-10). They write only to the throwaway database.

test.describe("read-only user (SEC-01)", () => {
  test.use({ storageState: VIEWER_STATE });

  test("can read but every write answers 403, whatever role header the browser sends", async ({ request, baseURL }) => {
    const origin = { origin: baseURL! };
    expect((await request.get("/api/devices")).status()).toBe(200);
    expect((await request.get("/api/settings")).status()).toBe(200);
    const spoof = { ...origin, "x-janus-role": "admin", "x-janus-user-id": "someone" };
    const writes = [
      await request.put("/api/settings", { data: { time_format: "24h" }, headers: spoof }),
      await request.post("/api/sync/mode", { data: { mode: "dry-run" }, headers: spoof }),
      await request.post("/api/groups", { data: {}, headers: origin }),
      await request.put("/api/providers/dhcp", { data: { kind: null }, headers: origin }),
      await request.put("/api/settings/auth", { data: {}, headers: origin }),
      await request.delete("/api/devices/1", { headers: origin }),
    ];
    for (const res of writes) {
      expect(res.status()).toBe(403);
      expect((await res.json()).detail).toMatch(/read-only/);
    }
  });

  test("sees the read-only notice and a readable error when a change is refused", async ({ page }) => {
    await page.goto("/pending");
    await settle(page);
    await expect(page.getByText(/Read-only account/).first()).toBeVisible();
    const form = page.locator("form").filter({ has: page.getByRole("button", { name: "Approve and assign IP" }) }).first();
    await form.getByRole("textbox").first().fill("Viewer attempt");
    await form.getByRole("combobox").selectOption({ label: "Smart home" });
    await form.getByRole("button", { name: "Next free" }).click();
    await form.getByRole("button", { name: "Approve and assign IP" }).click();
    await expect(form.getByText(/read-only/i)).toBeVisible();
  });
});

test("an admin does not see the read-only notice (SEC-01)", async ({ page }) => {
  await page.goto("/");
  await settle(page);
  await expect(page.getByText(/Read-only account/)).toHaveCount(0);
});

test.describe("sign-in rate limit per client (SEC-03)", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("one client hitting the limit does not lock out another one behind the same proxy", async ({ request, baseURL }) => {
    // The chain Traefik forwards: "<client>, <docker gateway>". Unique clients per viewport keep the buckets apart.
    const n = 1 + ([...test.info().project.name].reduce((a, c) => a + c.charCodeAt(0), 0) % 250);
    const attempt = (client: string) => request.post("/api/auth/sign-in/username", {
      data: { username: "nobody", password: "wrong-password-1" },
      headers: { origin: baseURL!, "x-forwarded-for": `${client}, 172.18.0.1` },
    });
    const codes: number[] = [];
    for (let i = 0; i < 5; i++) codes.push((await attempt(`203.0.113.${n}`)).status());
    expect(codes).toContain(429);
    expect((await attempt(`198.51.100.${n}`)).status()).not.toBe(429);
  });
});
