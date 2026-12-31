import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApproveForm } from "@/components/pending/approve-form";
import { api, ApiError } from "@/lib/api";
import * as featuresModule from "@/lib/features";
import { makeDevice, makeGroup } from "@/lib/test-data";
import type { Features } from "@/lib/types";

const device = makeDevice({ id: "dev-1", name: "Unknown 00:53:40", dhcp_hostname: "pixel-7", access: "pending", group_id: null, static_ip: null });
const GROUPS = [
  makeGroup({ id: 1, name: "People" }),
  makeGroup({ id: 2, name: "Power meters", range_start: "192.168.1.120", range_end: "192.168.1.129", default_access: "lan_only" }),
];
const GUESTS: Features = { guests: { enabled: true, pool: true } };

let free: string;
function setup({ features = {}, onDone = vi.fn(), of = device, rules = { auto_remove_hours: null as number | null, inactive_remove_hours: null } }: { features?: Features; onDone?: () => void; of?: typeof device; rules?: { auto_remove_hours: number | null; inactive_remove_hours: null } } = {}) {
  vi.spyOn(featuresModule, "useFeatures").mockReturnValue({ features, reload: async () => {} });
  vi.spyOn(api, "get").mockImplementation(async (path: string) => {
    if (path === "/groups") return GROUPS;
    if (path === "/guests/settings") return rules;
    if (path.includes("/next-free-ip")) return { ip: free };
    throw new Error(`unexpected ${path}`);
  });
  const post = vi.spyOn(api, "post").mockResolvedValue({ device, enforcement: "applied" });
  render(<ApproveForm device={of} onDone={onDone} />);
  return { post, onDone };
}
const choose = async (label: string, name: string) => userEvent.selectOptions(screen.getByLabelText(label), await screen.findByRole("option", { name }));
const approve = (name = "Approve") => userEvent.click(screen.getByRole("button", { name }));

describe("ApproveForm", () => {
  beforeEach(() => { free = "192.168.1.12"; });

  it("asks for a group, proposes the first free IP and posts the approval", async () => {
    const { post, onDone } = setup();
    await approve();
    expect(screen.getByText("Choose a group first.")).toBeTruthy();
    expect(post).not.toHaveBeenCalled();
    await choose("Group", "People");
    const ip = screen.getByLabelText("Reserved IP") as HTMLInputElement;
    await waitFor(() => expect(ip.value).toBe("192.168.1.12"));
    free = "192.168.1.13";
    await userEvent.click(screen.getByRole("button", { name: "First free" }));
    await waitFor(() => expect(ip.value).toBe("192.168.1.13"));
    await userEvent.clear(screen.getByLabelText("Name"));
    await userEvent.type(screen.getByLabelText("Name"), "PHONE_B");
    await approve();
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(post).toHaveBeenCalledWith("/devices/dev-1/approve", { name: "PHONE_B", group_id: 1, static_ip: "192.168.1.13", access: "authorized" });
  });

  it("follows the group's starting access and shows why the backend refused", async () => {
    free = "192.168.1.121";
    const { post, onDone } = setup();
    post.mockRejectedValue(new ApiError(422, "192.168.1.121 is already reserved"));
    await choose("Group", "Power meters");
    expect((screen.getByLabelText("Access") as HTMLSelectElement).value).toBe("lan_only");
    await approve();
    expect((await screen.findByRole("alert")).textContent).toContain("192.168.1.121 is already reserved");
    expect(post.mock.calls[0][1]).toMatchObject({ access: "lan_only" });
    expect(onDone).not.toHaveBeenCalled();
  });

  it("blocks", async () => {
    const { post, onDone } = setup();
    await userEvent.click(screen.getByRole("button", { name: "Block" }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(post).toHaveBeenCalledWith("/devices/dev-1/block");
  });

  it("hides LAN only when the DHCP provider cannot apply it, even as the group's starting access", async () => {
    const dhcp = { kind: "unifi", label: "UniFi", capabilities: ["reservations"], policies: ["full"], down_since: null };
    setup({ features: { providers: { dhcp, dns: null } } });
    expect(screen.queryByRole("option", { name: "LAN only" })).toBeNull();
    await choose("Group", "Power meters");
    expect((screen.getByLabelText("Access") as HTMLSelectElement).value).toBe("authorized");
  });

  it("offers Guest only when guests are on, and not to a device blocked before its approval", () => {
    setup({ features: { guests: { enabled: false, pool: false } } });
    expect(screen.queryByRole("option", { name: "Guest" })).toBeNull();
  });

  it("does not make a blocked device a guest, nor blocks it again", () => {
    setup({ features: GUESTS, of: { ...device, access: "blocked" } });
    expect(screen.queryByRole("option", { name: "Guest" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Block" })).toBeNull();
  });

  it("admits a guest with the chosen expiry, without a group", async () => {
    const { post, onDone } = setup({ features: GUESTS, rules: { auto_remove_hours: 24, inactive_remove_hours: null } });
    await choose("Access", "Guest");
    expect(await screen.findByRole("button", { name: "General rule (24 h)" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "3 days" }));
    await approve("Approve as guest");
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(post).toHaveBeenCalledWith("/devices/dev-1/guest", { name: "pixel-7", expires_in_hours: 72 });
  });

  it("forgets an expiry chosen before another access", async () => {
    const { post, onDone } = setup({ features: GUESTS });
    await choose("Access", "Guest");
    await userEvent.click(screen.getByRole("button", { name: "3 days" }));
    await choose("Access", "Full network");
    await choose("Access", "Guest");
    await approve("Approve as guest");
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(post).toHaveBeenCalledWith("/devices/dev-1/guest", { name: "pixel-7" });
  });
});
