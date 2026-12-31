import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { api } from "@/lib/api";
import { CanEditProvider } from "@/lib/can-edit";
import { makeDevice, makeGroup } from "@/lib/test-data";

import DevicesPage from "./page";
import DevicePage from "./[id]/page";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(window.location.search), useParams: () => ({ id: "tv" }), useRouter: () => ({ push: vi.fn() }), usePathname: () => "/devices",
}));

const DEVICES = [
  makeDevice({ id: "tv", name: "TV", static_ip: "192.168.1.150", private_mac: true, health: "critical", issues: [{ kind: "ip_mismatch", severity: "critical", message: "x", params: { current: "192.168.1.30", reserved: "192.168.1.150" } }] }),
  makeDevice({ id: "lap", name: "LAPTOP", static_ip: "192.168.1.9", group_id: 2 }),
  makeDevice({ id: "new", name: "newcomer", access: "pending", group_id: null, static_ip: null }),
];
const GROUPS = [makeGroup({ id: 1, name: "Media", range_start: "192.168.1.150", range_end: "192.168.1.159" }), makeGroup({ id: 2, name: "People", range_start: "192.168.1.2", range_end: "192.168.1.29" })];

beforeEach(() => {
  window.history.replaceState(null, "", "/devices");
  vi.spyOn(api, "get").mockImplementation(async (path: string) => {
    if (path === "/devices") return DEVICES;
    if (path === "/groups") return GROUPS;
    if (path === "/map") return { layout_version: 1, positions: [], links: [{ id: 1, source_id: "tv", target_id: "lap", kind: "wired", label: null }] };
    if (path === "/devices/tv") return DEVICES[0];
    if (path.startsWith("/groups/2/next-free-ip")) return { ip: "192.168.1.3" };
    if (path.endsWith("/services")) return [];
    if (path.endsWith("/facts")) return { summary: {}, facts: [] };
    if (path.includes("/presence")) return { start: "2026-10-01T00:00:00Z", end: "2026-10-08T00:00:00Z", periods: [] };
    throw new Error(`unexpected ${path}`);
  });
});
const names = () => screen.getAllByRole("checkbox", { name: /^Select (?!all)/ }).map((c) => c.getAttribute("aria-label")?.slice(7));

describe("the list", () => {
  it("groups the devices and says what is wrong with one", async () => {
    render(<DevicesPage />);
    const row = await screen.findByRole("row", { name: /TV/ });
    expect(names()).toEqual(["newcomer", "LAPTOP", "TV"]);
    expect(within(row).getByRole("link", { name: /^TV/ }).getAttribute("href")).toBe("/devices/tv");
    expect(within(row).getByTitle("Using 192.168.1.30 instead of its reserved address 192.168.1.150").textContent).toBe("Wrong IP");
    expect(within(row).getByText("Private MAC")).toBeTruthy();
    expect(await within(row).findByText("Cable · LAPTOP")).toBeTruthy();
  });

  it("keeps the filters in the address, for the list and the Excel file", async () => {
    render(<DevicesPage />);
    await screen.findByRole("row", { name: /TV/ });
    await userEvent.selectOptions(screen.getByLabelText("Group"), "People");
    expect(names()).toEqual(["LAPTOP"]);
    expect(window.location.search).toBe("?g=2");
    expect(screen.getByRole("link", { name: "Download Excel" }).getAttribute("href")).toBe("/api/devices/export.xlsx?group_id=2");
    await userEvent.type(screen.getByLabelText("Search devices"), "zz");
    await userEvent.click(screen.getByRole("button", { name: "Clear the filters" }));
    expect(names()).toHaveLength(3);
    expect(window.location.search).toBe("");
  });

  it("sorts by a column inside the groups or over the whole list", async () => {
    render(<DevicesPage />);
    await screen.findByRole("row", { name: /TV/ });
    await userEvent.click(screen.getByLabelText("Group by group"));
    await userEvent.click(screen.getByRole("button", { name: "Name" }));
    expect(names()).toEqual(["LAPTOP", "newcomer", "TV"]);
    await userEvent.click(screen.getByRole("button", { name: "Name" }));
    expect(names()).toEqual(["TV", "newcomer", "LAPTOP"]);
    expect(screen.getByRole("columnheader", { name: "Name" }).getAttribute("aria-sort")).toBe("descending");
  });

  it("moves the selected devices, but not one that waits for approval", async () => {
    const patch = vi.spyOn(api, "patch").mockResolvedValue(DEVICES[0]);
    render(<DevicesPage />);
    await userEvent.click(await screen.findByLabelText("Select TV"));
    const bulk = screen.getByRole("region", { name: "Actions on the selected devices" });
    await userEvent.click(screen.getByLabelText("Select newcomer"));
    expect((within(bulk).getByRole("button", { name: "Move" }) as HTMLButtonElement).disabled).toBe(true);
    await userEvent.click(screen.getByLabelText("Select newcomer"));
    await userEvent.selectOptions(within(bulk).getByLabelText("Move to"), "People");
    await userEvent.click(within(bulk).getByRole("button", { name: "Move" }));
    await waitFor(() => expect(patch).toHaveBeenCalledWith("/devices/tv", { group_id: 2, static_ip: "192.168.1.3" }));
    await waitFor(() => expect(screen.queryByRole("region", { name: "Actions on the selected devices" })).toBeNull());
  });
});

describe("the device page", () => {
  it("saves only what changed, with a free address of the new group", async () => {
    const patch = vi.spyOn(api, "patch").mockResolvedValue(DEVICES[0]);
    render(<DevicePage />);
    expect(await screen.findByText(/Using 192.168.1.30 instead/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    await userEvent.selectOptions(await screen.findByLabelText("Group"), await screen.findByRole("option", { name: "People" }));
    await waitFor(() => expect((screen.getByLabelText("Reserved IP") as HTMLInputElement).value).toBe("192.168.1.3"));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(patch).toHaveBeenCalledWith("/devices/tv", { group_id: 2, static_ip: "192.168.1.3" }));
  });

  it("is read-only for an account that cannot edit", async () => {
    render(<CanEditProvider value={false}><DevicePage /></CanEditProvider>);
    for (const name of ["Block", "Rename", "Delete", "Scan now"]) expect(((await screen.findByRole("button", { name })) as HTMLButtonElement).disabled, name).toBe(true);
    expect((screen.getByLabelText("Access") as HTMLSelectElement).disabled).toBe(true);
  });
});
