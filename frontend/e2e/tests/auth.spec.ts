import { expect, test } from "@playwright/test";

import { ADMIN } from "../global-setup";
import { overflow, shot, watch } from "../helpers";

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("pages redirect to /login with a callback", async ({ page }) => {
    await page.goto("/devices");
    await expect(page).toHaveURL(/\/login\?callbackUrl=%2Fdevices/);
  });

  test("login page renders, rejects a wrong password and fits the viewport", async ({ page }, info) => {
    const problems = watch(page, [/sign-in\/username/, /401/, /429/]);
    await page.goto("/login");
    await page.getByLabel("Username").fill(ADMIN.username);
    await page.getByLabel("Password", { exact: true }).fill("wrong-password-123");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.locator("#content [role=alert]")).toBeVisible();
    await shot(page, info, "login_error");
    expect((await overflow(page)).overflowing).toBe(false);
    expect(problems).toEqual([]);
  });

  test("password sign-in lands on the callback page", async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto("/login?callbackUrl=%2Fgroups");
    await page.getByLabel("Username").fill(ADMIN.username);
    await page.getByLabel("Password", { exact: true }).fill(ADMIN.password);
    // better-auth rate-limits sign-in (3 per 10 s): retry after the window instead of failing.
    await expect(async () => {
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await expect(page).toHaveURL(/\/groups$/, { timeout: 3_000 });
    }).toPass({ intervals: [11_000], timeout: 45_000 });
  });

  test("sign-in is rate limited", async ({ request }) => {
    const codes: number[] = [];
    for (let i = 0; i < 5; i++) {
      const r = await request.post("/api/auth/sign-in/username", { data: { username: "nobody", password: "wrong-password-1" }, headers: { origin: test.info().project.use.baseURL! } });
      codes.push(r.status());
    }
    expect(codes).toContain(429);
  });

  test("an unreachable OIDC provider has no button; password sign-in stays (F27, bug #10)", async ({ page }, info) => {
    await page.goto("/login");
    await expect(page.getByLabel("Username")).toBeVisible();
    await expect(page.getByRole("button", { name: /Authentik/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
    await shot(page, info, "login_oidc_unreachable");
  });

  test("API answers 401 without a session", async ({ request }) => {
    expect((await request.get("/api/devices")).status()).toBe(401);
  });
});

test("the browser never reaches /api/internal (F28)", async ({ request }) => {
  expect((await request.get("/api/internal/auth-config")).status()).toBe(404);
  expect((await request.get("/api/%69nternal/auth-config")).status()).toBe(404);
});

test("cross-site writes are refused (F28)", async ({ request }) => {
  const res = await request.post("/api/groups", { headers: { origin: "https://evil.example", "sec-fetch-site": "cross-site" }, data: {} });
  expect(res.status()).toBe(403);
});

test("security headers are set (F28)", async ({ request }) => {
  const h = (await request.get("/login")).headers();
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["strict-transport-security"]).toContain("max-age");
  info: { test.info().annotations.push({ type: "csp", description: h["content-security-policy"] ?? "missing" }); }
});
