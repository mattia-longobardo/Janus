import { expect, request as pwRequest, test, type APIRequestContext } from "@playwright/test";

import { settle, shot, watch } from "../helpers";

// Main user flows. They write to the throwaway database only; no network provider is configured.
// Known bugs are written as the expected behaviour and marked test.fail(): the suite stays green while they exist
// and turns red (unexpected pass) once they are fixed, so the marker can be removed.
test.describe.configure({ mode: "serial" });

const tag = () => test.info().project.name.replace(/[^a-z0-9]/g, "");

async function pendingDevice(api: APIRequestContext) {
  const pending = (await (await api.get("/api/devices?access=pending")).json()) as { id: number; mac: string; name: string }[];
  expect(pending.length, "seed more pending devices").toBeGreaterThan(0);
  return pending[0];
}

test("approve a pending device from /pending (F6)", async ({ page }, info) => {
  const problems = watch(page);
  const device = await pendingDevice(page.request);
  await page.goto("/pending");
  await settle(page);
  const form = page.locator("form").filter({ has: page.locator(`#ip-${device.id}`) });
  await form.getByRole("textbox").first().fill(`Tablet ${tag()}`);
  await form.getByRole("combobox").selectOption({ label: "Smart home" }); // 9 free addresses: one approval per viewport on a fresh seed
  await form.getByRole("button", { name: "Next free" }).click();
  await expect(form.locator(`#ip-${device.id}`)).toHaveValue(/^192\.168\.1\.10\d$/);
  await form.getByRole("button", { name: "Approve and assign IP" }).click();
  await expect(page.getByText(new RegExp(`Tablet ${tag()}.*`)).first()).toBeVisible();
  await shot(page, info, "flow_approve");
  const after = await (await page.request.get(`/api/devices/${device.id}`)).json();
  expect(after.access).toBe("authorized");
  expect(after.hostname).toMatch(new RegExp(`^tablet-${tag()}(-\\d+)?$`));
  expect(problems).toEqual([]);
});

test("search, access filter and Excel export on /devices (F1, F24)", async ({ page }, info) => {
  await page.goto("/devices");
  await settle(page);
  await page.getByRole("searchbox", { name: "Search devices" }).or(page.getByLabel("Search devices")).fill("LAPTOP");
  await expect(page.getByText("LAPTOP_A").first()).toBeVisible();
  await expect(page.getByText("PHONE_A")).toHaveCount(0);
  await shot(page, info, "flow_devices_search");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByText("Download Excel").click()]);
  expect(download.suggestedFilename()).toMatch(/^janus-devices-\d{4}-\d{2}-\d{2}\.xlsx$/);
});

test("health marker for a risky service is shown (F5, F13)", async ({ page }) => {
  const laptop = ((await (await page.request.get("/api/devices")).json()) as { id: number; mac: string; health: string }[])
    .find((d) => d.mac === "00:00:5E:00:53:10")!;
  expect(laptop.health).toBe("critical");
  await page.goto(`/devices/${laptop.id}`);
  await settle(page);
  await expect(page.getByText(/telnet/i).first()).toBeVisible();
});

test("rename a device: hostname regenerated and device.updated logged (F1, F16)", async ({ page }) => {
  const phone = ((await (await page.request.get("/api/devices")).json()) as { id: number; mac: string }[])
    .find((d) => d.mac === "02:00:5E:00:53:11")!;
  const res = await page.request.patch(`/api/devices/${phone.id}`, { data: { name: `Phone Ä ${tag()}` } });
  expect(res.status()).toBe(200);
  expect((await res.json()).hostname).toBe(`phone-a-${tag()}`);
  const events = await (await page.request.get(`/api/events?type=device.updated&mac=${encodeURIComponent("02:00:5E:00:53:11")}`)).json();
  expect(events[0].payload.changes.name[1]).toBe(`Phone Ä ${tag()}`);
});

test("group create, refuse delete while in use, delete when empty (F2)", async ({ page }, info) => {
  const api = page.request;
  const base = info.project.name.startsWith("mobile") ? 200 : 210;
  const stale = ((await (await api.get("/api/groups")).json()) as { id: number; name: string }[]).find((g) => g.name === `E2E ${tag()}`);
  if (stale) await api.delete(`/api/groups/${stale.id}`); // left over by an interrupted run
  const created = await api.post("/api/groups", {
    data: { name: `E2E ${tag()}`, color: "#3366CC", icon: "device", range_start: `192.168.1.${base}`, range_end: `192.168.1.${base + 5}`, default_access: "authorized" },
  });
  expect(created.status(), await created.text()).toBe(201);
  const group = await created.json();
  const dup = await api.post("/api/groups", {
    data: { name: `E2E ${tag()}`, color: "#3366CC", icon: "device", range_start: "192.168.1.230", range_end: "192.168.1.231", default_access: "authorized" },
  });
  expect(dup.status()).toBe(409);
  const overlap = await api.post("/api/groups", {
    data: { name: `E2E overlap ${tag()}`, color: "#3366CC", icon: "device", range_start: "192.168.1.245", range_end: "192.168.1.246", default_access: "authorized" },
  });
  expect(overlap.status(), "range inside the quarantine pool").toBe(422);
  await page.goto("/groups");
  await settle(page);
  await expect(page.getByText(`E2E ${tag()}`).first()).toBeVisible();
  await shot(page, info, "flow_groups");
  const people = ((await (await api.get("/api/groups")).json()) as { id: number; name: string }[]).find((g) => g.name === "People")!;
  expect((await api.delete(`/api/groups/${people.id}`)).status()).toBe(409);
  expect((await api.delete(`/api/groups/${group.id}`)).ok()).toBe(true);
});

test("add a guest by MAC on /guests (F11)", async ({ page }, info) => {
  const problems = watch(page);
  const mac = info.project.name.startsWith("mobile") ? "00:00:5E:00:53:C2" : "00:00:5E:00:53:C1";
  const old = ((await (await page.request.get("/api/devices?access=guest")).json()) as { id: number; mac: string }[]).find((g) => g.mac === mac);
  if (old) await page.request.delete(`/api/guests/${old.id}`); // left over by a previous run
  await page.goto("/guests");
  await settle(page);
  await page.getByRole("button", { name: /Add guest/ }).first().click();
  await page.getByLabel("MAC address").fill(mac);
  await page.getByLabel("Name").fill(`Visitor ${tag()}`);
  await page.getByRole("button", { name: "Save guest" }).click();
  await expect(page.getByText(`Visitor ${tag()}`).first()).toBeVisible();
  await shot(page, info, "flow_guest");
  const guests = (await (await page.request.get("/api/devices?access=guest")).json()) as { mac: string; static_ip: string | null }[];
  expect(guests.find((g) => g.mac === mac)?.static_ip).toBeNull();
  expect(problems).toEqual([]);
});

test("IP plan CSV export (F2, F24)", async ({ page }) => {
  await page.goto("/ip-plan");
  await settle(page);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export" }).click()]);
  expect(download.suggestedFilename()).toBe("janus-ip-plan.csv");
});

test("settings: time format and a maintenance window round-trip (F19, F20)", async ({ page }) => {
  const api = page.request;
  expect((await api.put("/api/settings", { data: { time_format: "12h" } })).status()).toBe(200);
  expect((await (await api.get("/api/settings")).json()).time_format).toBe("12h");
  expect((await api.put("/api/settings", { data: { time_format: "24h" } })).status()).toBe(200);
  const win = await api.post("/api/maintenance-windows", { data: { name: `E2E ${tag()}`, start_time: "03:00", duration_min: 10, days: 127, enabled: true, mute_alerts: true, pause_isolation: false } });
  expect(win.ok(), await win.text()).toBe(true);
  expect((await api.delete(`/api/maintenance-windows/${(await win.json()).id}`)).ok()).toBe(true);
  expect((await api.put("/api/settings", { data: { network: { subnet: "10.0.0.0/8" } } })).status(), "subnet wider than /16").toBe(422);
});

test("enforcement cannot switch to apply without a DHCP provider (F7)", async ({ page }) => {
  const res = await page.request.post("/api/sync/mode", { data: { mode: "apply" } });
  expect(res.status()).toBe(409);
  expect((await page.request.post("/api/sync/apply")).status()).toBe(404);
});

test("theme choice persists across reloads (F30)", async ({ page }) => {
  await page.goto("/settings");
  await settle(page);
  await page.getByRole("group", { name: "Theme" }).getByRole("button", { name: "dark" }).click();
  await page.goto("/groups");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(await page.evaluate(() => localStorage.getItem("janus.theme"))).toBe("dark");
  await page.evaluate(() => localStorage.removeItem("janus.theme"));
});

test("KNOWN BUG: /settings renders on the server without a 500 and keeps the theme", async ({ page }) => {
  test.fail(true, "better-auth useSession runs during SSR with a second React copy (serverExternalPackages): 500, client re-render drops data-theme");
  await page.goto("/devices");
  await page.evaluate(() => localStorage.setItem("janus.theme", "dark"));
  try {
    const res = await page.goto("/settings");
    await settle(page);
    expect(res?.status()).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark", { timeout: 2_000 });
  } finally {
    await page.evaluate(() => localStorage.removeItem("janus.theme"));
  }
});

// --- Known open issues (docs/features.md "Open question"), expected to fail until fixed ---------------------------

test("KNOWN BUG F16: the event type filter offers sync.mode, group.compacted and settings.*", async ({ page }) => {
  test.fail(true, "EVENT_TYPES in lib/events.ts lacks these types");
  await page.goto("/events");
  await settle(page);
  const options = await page.locator("select").first().locator("option").evaluateAll((els) => els.map((e) => (e as HTMLOptionElement).value));
  expect(options).toEqual(expect.arrayContaining(["sync.mode", "group.compacted", "settings.network"]));
});

test("KNOWN BUG F2: Close gaps preview does not promise an immediate provider write", async ({ page }) => {
  test.fail(true, "compact_group only commits; the provider gets the change at the next reconcile");
  const api = page.request;
  // A group with a gap: its only member sits at the end of the range, so the preview has a move.
  const name = `Gaps ${tag()}`;
  const base = page.viewportSize()!.width >= 1024 ? 220 : 226;
  const stale = ((await (await api.get("/api/groups")).json()) as { id: number; name: string }[]).find((g) => g.name === name);
  if (stale) await api.delete(`/api/groups/${stale.id}`);
  const group = await (await api.post("/api/groups", {
    data: { name, color: "#3366CC", icon: "device", range_start: `192.168.1.${base}`, range_end: `192.168.1.${base + 3}`, default_access: "authorized" },
  })).json();
  const plug = ((await (await api.get("/api/devices")).json()) as { id: number; mac: string; group_id: number; static_ip: string }[])
    .find((d) => d.mac === "00:00:5E:00:53:20")!;
  expect((await api.patch(`/api/devices/${plug.id}`, { data: { group_id: group.id, static_ip: `192.168.1.${base + 3}` } })).status()).toBe(200);
  try {
    await page.goto("/groups");
    await settle(page);
    await page.getByRole("button", { name: new RegExp(`^${name}`) }).click();
    await page.getByRole("button", { name: /Close gaps/ }).first().click();
    await expect(page.getByLabel("Close gaps preview")).toBeVisible();
    await expect(page.getByText("gets the new reservations at once")).toHaveCount(0, { timeout: 2_000 });
  } finally {
    await api.patch(`/api/devices/${plug.id}`, { data: { group_id: plug.group_id, static_ip: plug.static_ip } });
    await api.delete(`/api/groups/${group.id}`);
  }
});

test("F2/F20: the IP plan grid draws every address of a /23, one /24 block per page", async ({ page }, info) => {
  test.skip(page.viewportSize()!.width < 768, "below 768 px the IP plan is a list by range, not a grid");
  const api = page.request;
  expect((await api.put("/api/settings", { data: { network: { subnet: "192.168.0.0/23" } } })).status()).toBe(200);
  try {
    await page.goto("/ip-plan");
    await settle(page);
    await shot(page, info, "ipplan_slash23");
    const map = page.getByLabel("Address map");
    // The grid shows one /24 at a time (bug #5 fixed with pagination): both blocks together hold all 512 addresses.
    await page.getByLabel("Show block").selectOption({ index: 0 });
    const first = await map.locator("[title]").count();
    await page.getByLabel("Show block").selectOption({ index: 1 });
    const second = await map.locator("[title]").count();
    expect(first + second).toBeGreaterThanOrEqual(510);
  } finally {
    await api.put("/api/settings", { data: { network: { subnet: null } } });
  }
});

test("KNOWN BUG F7/F28: a non-admin user cannot change enforcement or settings", async ({ page, baseURL }, info) => {
  test.fail(true, "the API has no role check; admin-only is a UI rule");
  test.setTimeout(60_000);
  const username = `viewer${tag()}`.slice(0, 30);
  const created = await page.request.post("/api/auth/admin/create-user", {
    data: { email: `${username}@local.invalid`, password: "viewer-Password-1", name: username, role: "user", data: { username, source: "local" } },
    headers: { origin: baseURL! },
  });
  expect(created.status(), await created.text()).toBe(200);
  const viewer = await pwRequest.newContext({ baseURL });
  try {
    await expect(async () => {
      const r = await viewer.post("/api/auth/sign-in/username", { data: { username, password: "viewer-Password-1" }, headers: { origin: baseURL! } });
      expect(r.status()).toBe(200);
    }).toPass({ intervals: [11_000], timeout: 45_000 });
    const writes = {
      "PUT /api/settings": (await viewer.put("/api/settings", { data: { time_format: "24h" }, headers: { origin: baseURL! } })).status(),
      "POST /api/groups": (await viewer.post("/api/groups", { data: { name: `viewer ${tag()}`, color: "#112233", icon: "device", range_start: "192.168.1.236", range_end: "192.168.1.237", default_access: "authorized" }, headers: { origin: baseURL! } })).status(),
    };
    info.annotations.push({ type: "viewer-writes", description: JSON.stringify(writes) });
    const g = ((await (await page.request.get("/api/groups")).json()) as { id: number; name: string }[]).find((x) => x.name === `viewer ${tag()}`);
    if (g) await page.request.delete(`/api/groups/${g.id}`);
    expect(Object.values(writes).every((s) => s === 403)).toBe(true);
  } finally {
    await viewer.dispose();
  }
});
