import { expect, request as pwRequest, test, type APIRequestContext } from "@playwright/test";

import { settle, shot, watch } from "../helpers";

// Main user flows. They write to the throwaway database only; no network provider is configured.
// The bugs found by PERS-1089 are fixed; their tests stay as regression tests ("bug #N" in the title).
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
  await page.goto(`/pending#${device.id}`);
  await settle(page);
  // One request at a time on a phone, one per row on a desktop.
  const phone = page.viewportSize()!.width < 768;
  const form = phone ? page.getByRole("main") : page.locator(`#req-${device.id}`);
  await expect(form.getByText(device.mac).first()).toBeAttached();
  if (!phone && (await form.getAttribute("open")) === null) await form.locator("summary").click();
  await form.getByLabel("Name", { exact: true }).fill(`Tablet ${tag()}`);
  // 9 free addresses: one approval per viewport on a fresh seed
  if (phone) await form.getByRole("radio", { name: "Smart home" }).click();
  else await form.getByLabel("Group", { exact: true }).selectOption({ label: "Smart home" });
  await form.getByRole("button", { name: "First free" }).click();
  await expect(form.getByLabel("Reserved IP")).toHaveValue(/^192\.168\.1\.10\d$/);
  await (phone ? page : form).getByRole("button", { name: /^Approve/ }).first().click();
  await expect.poll(async () => (await (await page.request.get(`/api/devices/${device.id}`)).json()).access).toBe("authorized");
  await shot(page, info, "flow_approve");
  const after = await (await page.request.get(`/api/devices/${device.id}`)).json();
  expect(after.access).toBe("authorized");
  expect(after.hostname).toMatch(new RegExp(`^tablet-${tag()}(-\\d+)?$`));
  expect(problems).toEqual([]);
});

test("search, access filter and Excel export on /devices (F1, F24)", async ({ page }, info) => {
  await page.goto("/devices");
  await settle(page);
  await page.getByRole("main").getByRole("searchbox").fill("LAPTOP");
  await expect(page.getByText("LAPTOP_A").first()).toBeVisible();
  await expect(page.getByText("PHONE_A")).toHaveCount(0);
  await shot(page, info, "flow_devices_search");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: /Excel/ }).click()]);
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

test("set and remove the access hours of a group (F32)", async ({ page }, info) => {
  const problems = watch(page);
  const api = page.request;
  const name = `Hours ${tag()}`;
  const base = 130 + 10 * (["desktop-1440", "desktop-1280", "tablet-768", "mobile-390", "mobile-360"].indexOf(info.project.name));
  type Row = { id: number; name: string; access_hours: unknown };
  const groups = async () => (await (await api.get("/api/groups")).json()) as Row[];
  const stale = (await groups()).find((g) => g.name === name);
  if (stale) await api.delete(`/api/groups/${stale.id}`);
  const group = (await (await api.post("/api/groups", {
    data: { name, color: "#3366CC", icon: "device", range_start: `192.168.1.${base}`, range_end: `192.168.1.${base + 5}`, default_access: "authorized" },
  })).json()) as Row;
  const saved = async () => (await groups()).find((g) => g.id === group.id)!.access_hours;
  try {
    const open = async () => {
      await page.goto(`/groups?edit=${group.id}${page.viewportSize()!.width < 768 ? "&v=hours" : ""}`);
      await settle(page);
    };
    await open();
    await page.getByRole("radio", { name: "Only at certain hours" }).click();
    await page.getByRole("group", { name: /^Slot/ }).getByLabel("From").fill("22:00");
    await page.getByRole("group", { name: /^Slot/ }).getByLabel("To", { exact: true }).fill("07:30");
    await expect(page.getByText(/next day|day after/i).first()).toBeVisible();
    // Not a full-page picture: it resizes the window for a moment, which resets a form being filled in.
    await page.screenshot({ path: info.outputPath("flow_hours.png") });
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect.poll(saved).toEqual([{ days: [0, 1, 2, 3, 4], from: "22:00", to: "07:30" }]);
    await open();
    await page.getByRole("radio", { name: "Always" }).click();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect.poll(saved).toBeNull();
    expect(problems).toEqual([]);
  } finally {
    await api.delete(`/api/groups/${group.id}`);
  }
});

test("add a guest by MAC on /guests (F11)", async ({ page }, info) => {
  const problems = watch(page);
  const mac = info.project.name.startsWith("mobile") ? "00:00:5E:00:53:C2" : "00:00:5E:00:53:C1";
  const old = ((await (await page.request.get("/api/devices?access=guest")).json()) as { id: number; mac: string }[]).find((g) => g.mac === mac);
  if (old) await page.request.delete(`/api/guests/${old.id}`); // left over by a previous run
  await page.goto("/guests");
  await settle(page);
  await page.getByRole("button", { name: /^Add( guest)?$/ }).first().click();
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
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export CSV" }).click()]);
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
  await page.goto("/more");
  await settle(page);
  await page.getByRole("radiogroup", { name: "Theme" }).getByRole("radio", { name: "Dark" }).click();
  await page.goto("/groups");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(await page.evaluate(() => localStorage.getItem("janus.theme"))).toBe("dark");
  await page.evaluate(() => localStorage.removeItem("janus.theme"));
});

test("bug #1: /settings renders on the server without a 500 and keeps the theme", async ({ page }) => {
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

test("bug #8 (F16): the event type filter offers sync.mode, group.compacted and settings.*", async ({ page }) => {
  await page.goto("/events");
  await settle(page);
  const kinds = page.getByLabel("Type", { exact: true });
  if (page.viewportSize()!.width < 768) {
    await expect(kinds.getByRole("button")).not.toHaveCount(0);
    return; // a phone filters by family
  }
  const options = await kinds.locator("option").evaluateAll((els) => els.map((e) => (e as HTMLOptionElement).value));
  expect(options).toEqual(expect.arrayContaining(["sync.mode", "group.compacted", "settings.network"]));
});

test("bug #7 (F2): Close gaps preview does not promise an immediate provider write", async ({ page }) => {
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
    await page.goto(`/groups?edit=${group.id}`);
    await settle(page);
    await page.getByRole("button", { name: /Close gaps/ }).first().click();
    const preview = page.getByRole("dialog");
    await expect(preview.getByText(`192.168.1.${base + 3} → 192.168.1.${base}`)).toBeVisible();
    await expect(preview.getByText(/DHCP does not change|at the next sync/)).toBeVisible();
  } finally {
    await api.patch(`/api/devices/${plug.id}`, { data: { group_id: plug.group_id, static_ip: plug.static_ip } });
    await api.delete(`/api/groups/${group.id}`);
  }
});

test("F2/F20: the IP plan draws every address of a /23, one /24 block at a time (bug #5)", async ({ page }, info) => {
  const api = page.request;
  expect((await api.put("/api/settings", { data: { network: { subnet: "192.168.0.0/23" } } })).status()).toBe(200);
  try {
    await page.goto("/ip-plan");
    await settle(page);
    await shot(page, info, "ipplan_slash23");
    if (page.viewportSize()!.width < 768) {
      // A phone gets a picture without targets, then a list by range.
      await expect(page.getByRole("img", { name: /^256 addresses/ })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Ranges" })).toBeVisible();
      return;
    }
    const grid = page.getByRole("group", { name: /addresses in block/ });
    const cells = grid.getByRole("button");
    const block = page.getByLabel("Block", { exact: true });
    const values = await block.locator("option").evaluateAll((els) => els.map((e) => (e as HTMLOptionElement).value));
    let total = 0;
    for (const value of values) {
      await block.selectOption(value);
      total += await cells.count();
    }
    expect(total).toBe(512);
    // Roving tabindex: one tab stop, arrows move it.
    await expect(grid.locator('[tabindex="0"]')).toHaveCount(1);
    const start = Number(await grid.locator('[tabindex="0"]').getAttribute("data-n"));
    await grid.locator('[tabindex="0"]').focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator(":focus")).toHaveAttribute("data-n", String(start + 1));
  } finally {
    await api.put("/api/settings", { data: { network: { subnet: null } } });
  }
});

test("bug #2 (F7/F28): a non-admin user cannot change enforcement or settings", async ({ page, baseURL }, info) => {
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
