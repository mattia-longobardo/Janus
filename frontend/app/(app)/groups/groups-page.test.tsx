import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import GroupsPage from "@/app/(app)/groups/page";
import { DialogsProvider } from "@/components/kit/dialogs";
import { ApiError, api } from "@/lib/api";
import * as featuresModule from "@/lib/features";
import * as settingsModule from "@/lib/settings-context";
import { makeGroup } from "@/lib/test-data";
import type { Features, GuestSettings, ProviderRef, Schedule } from "@/lib/types";

const RULES: GuestSettings = { auto_remove_hours: null, inactive_remove_hours: 6, color: "#123456", icon: "guest", access_hours: null, hours: null };
const nav = vi.hoisted(() => ({ query: "", push: vi.fn(), replace: vi.fn() }));
const state = vi.hoisted(() => ({ groups: [] as unknown[], rules: undefined as unknown, rulesError: undefined as string | undefined }));
const NONE: never[] = [];

vi.mock("next/navigation", () => ({ useRouter: () => nav, useSearchParams: () => new URLSearchParams(nav.query), usePathname: () => "/groups" }));
vi.mock("@/lib/use-resource", () => ({
  useResource: (path: string | null) => ({
    data: path === "/groups" ? state.groups : path === "/guests/settings" ? state.rules : NONE,
    error: path === "/guests/settings" ? state.rulesError : undefined,
    loading: false,
    reload: async () => {},
  }),
}));

const pihole: ProviderRef = { kind: "pihole", label: "Pi-hole", capabilities: ["reservations", "quarantine"], policies: ["full", "lan_only"], down_since: null };
const unifi: ProviderRef = { kind: "unifi", label: "UniFi", capabilities: ["reservations"], policies: ["full"], down_since: null };
const hours = (supported: boolean) => ({ groups: supported, guests: supported, lease_s: 86_400, dry_run: false });
const SLOT = { days: [0, 1], from: "22:00", to: "06:00" };

function show(features: Features, query = "") {
  nav.query = query;
  vi.spyOn(featuresModule, "useFeatures").mockReturnValue({ features, reload: async () => {} });
  render(<DialogsProvider><GroupsPage /></DialogsProvider>);
}
const save = () => userEvent.click(screen.getByRole("button", { name: "Save" }));
const access = () => [...(screen.getByLabelText("Starting access") as HTMLSelectElement).options].map((o) => o.text);

beforeEach(() => {
  vi.restoreAllMocks();
  nav.push.mockClear();
  state.groups = [makeGroup({ id: 1, name: "People", scan_enabled: true }), makeGroup({ id: 2, name: "Power meters", default_access: "lan_only" })];
  state.rules = RULES;
  state.rulesError = undefined;
});

describe("groups follow the DHCP provider", () => {
  it("lists the quarantine and offers LAN only with Pi-hole", () => {
    show({ providers: { dhcp: pihole, dns: null }, hours: hours(true) }, "edit=1");
    expect(screen.getByText("Quarantine")).toBeTruthy();
    expect(access()).toEqual(["Full network", "LAN only"]);
  });

  it("hides them with UniFi and refuses new access hours", () => {
    show({ providers: { dhcp: unifi, dns: null }, hours: hours(false) }, "edit=1");
    expect(screen.queryByText("Quarantine")).toBeNull();
    expect(access()).toEqual(["Full network"]);
    expect((screen.getByRole("radio", { name: "Only at certain hours" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/UniFi holds DHCP/)).toBeTruthy();
  });

  it("keeps LAN only on a group that already has it", () => {
    show({ providers: { dhcp: unifi, dns: null } }, "edit=2");
    expect(access()).toEqual(["Full network", "LAN only"]);
  });
});

describe("group editor", () => {
  const features: Features = { providers: { dhcp: pihole, dns: null }, hours: hours(true) };

  it("sends only what changed", async () => {
    const patch = vi.spyOn(api, "patch").mockResolvedValue({});
    show(features, "edit=1");
    expect((screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(true);
    await userEvent.click(screen.getByRole("switch", { name: "Alert when a device is offline for" }));
    await save();
    await waitFor(() => expect(patch).toHaveBeenCalledWith("/groups/1", { offline_alert_hours: 24 }));
    expect(nav.push).toHaveBeenCalledWith("/groups", { scroll: false });
  });

  it("adds access hours, asks for a day before saving, and says when they end the next day", async () => {
    state.groups = [makeGroup({ id: 1, access_hours: [SLOT] as Schedule })];
    const patch = vi.spyOn(api, "patch").mockResolvedValue({});
    show(features, "edit=1");
    expect(screen.getByText(/Ends at 06:00/)).toBeTruthy();
    const days = within(screen.getByRole("group", { name: "Days" }));
    await userEvent.click(days.getByRole("button", { name: "Monday" }));
    await userEvent.click(days.getByRole("button", { name: "Tuesday" }));
    await save();
    expect(patch).not.toHaveBeenCalled();
    await userEvent.click(days.getByRole("button", { name: "Friday" }));
    await save();
    await waitFor(() => expect(patch).toHaveBeenCalledWith("/groups/1", { access_hours: [{ ...SLOT, days: [4] }] }));
  });

  it("cannot delete a group with devices", () => {
    state.groups = [makeGroup({ id: 1, device_count: 3 })];
    show(features, "edit=1");
    expect((screen.getByRole("button", { name: "Delete" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("Move its 3 devices to another group first.")).toBeTruthy();
  });

  it("previews the closed gaps, then applies them on confirmation", async () => {
    state.groups = [makeGroup({ id: 7, device_count: 2 })];
    const post = vi.spyOn(api, "post").mockResolvedValue({ moves: [{ device_id: "a", name: "LAPTOP", from: "192.168.1.14", to: "192.168.1.11" }], unchanged: 1, pinned: [{ name: "Gateway", ip: "192.168.1.1" }] });
    show(features, "edit=7");
    await userEvent.click(screen.getByRole("button", { name: "Close gaps…" }));
    expect(await screen.findByText("192.168.1.14 → 192.168.1.11")).toBeTruthy();
    expect(screen.getByText("fixed")).toBeTruthy();
    expect(post).toHaveBeenLastCalledWith("/groups/7/compact?dry_run=true");
    await userEvent.click(screen.getByText("Apply"));
    await waitFor(() => expect(post).toHaveBeenLastCalledWith("/groups/7/compact?dry_run=false"));
    expect(await screen.findByText("1 address changed.")).toBeTruthy();
  });
});

describe("guests editor", () => {
  const guests: Features = { providers: { dhcp: null, dns: null }, guests: { enabled: true, pool: false, color: "#123456", icon: "guest" } };

  it("saves the pool to settings and only the changed rules to the guest settings", async () => {
    const put = vi.spyOn(api, "put").mockResolvedValue({});
    show(guests, "edit=guests");
    await userEvent.type(screen.getByLabelText("From"), "192.168.1.200");
    await userEvent.type(screen.getByLabelText("To"), "192.168.1.229");
    await userEvent.click(screen.getByRole("radio", { name: "Bronze" }));
    await userEvent.click(screen.getByRole("switch", { name: "Remove after being added, once past" }));
    await save();
    await waitFor(() => expect(put).toHaveBeenCalledTimes(2));
    expect(put).toHaveBeenNthCalledWith(1, "/settings", { network: { guest_start: "192.168.1.200", guest_end: "192.168.1.229" } });
    expect(put).toHaveBeenNthCalledWith(2, "/guests/settings", { auto_remove_hours: 24, color: "#9A7240" });
  });

  it("asks for valid hours instead of saving", async () => {
    const put = vi.spyOn(api, "put").mockResolvedValue({});
    show(guests, "edit=guests");
    const field = screen.getByLabelText("Hours: Remove guests not seen for");
    await userEvent.clear(field);
    await userEvent.type(field, "9000");
    await save();
    expect(screen.getByText("Enter a whole number between 1 and 8,760.")).toBeTruthy();
    expect(put).not.toHaveBeenCalled();
  });

  it("shows a refused pool under its field and leaves the guest settings alone", async () => {
    const put = vi.spyOn(api, "put").mockRejectedValue(new ApiError(422, "guest_end: some reason"));
    show(guests, "edit=guests");
    await userEvent.type(screen.getByLabelText("From"), "192.168.1.200");
    await userEvent.click(screen.getByRole("switch", { name: "Remove after being added, once past" }));
    await save();
    const error = await screen.findByText("some reason");
    expect(error.id).toBe(screen.getByLabelText("To").getAttribute("aria-describedby"));
    expect(put).toHaveBeenCalledTimes(1);
  });

  it("keeps the refused edits when only the pool was saved", async () => {
    let current = settingsModule.DEFAULT_SETTINGS;
    const reload = vi.fn(async () => { current = { ...current, network: { ...current.network, guest_start: "192.168.1.200", guest_end: "192.168.1.229" } }; });
    vi.spyOn(settingsModule, "useSettings").mockImplementation(() => ({ settings: current, reload }));
    vi.spyOn(api, "put").mockImplementation(async (path: string) => {
      if (path === "/guests/settings") throw new ApiError(422, "icon: too long");
      return {};
    });
    show(guests, "edit=guests");
    await userEvent.type(screen.getByLabelText("From"), "192.168.1.200");
    await userEvent.type(screen.getByLabelText("To"), "192.168.1.229");
    await userEvent.click(screen.getByRole("switch", { name: "Remove after being added, once past" }));
    await save();
    expect((await screen.findByRole("alert")).textContent).toContain("icon");
    expect((screen.getByLabelText("From") as HTMLInputElement).value).toBe("192.168.1.200");
    expect(screen.getByRole("switch", { name: "Remove after being added, once past" }).getAttribute("aria-checked")).toBe("true");
    expect((screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("says when the guest settings cannot be loaded", () => {
    state.rules = undefined;
    state.rulesError = "Server error";
    show(guests, "edit=guests");
    expect(screen.getByRole("alert").textContent).toContain("Server error");
  });
});
