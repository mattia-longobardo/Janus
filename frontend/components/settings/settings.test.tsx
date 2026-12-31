import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";

import { DialogsProvider } from "@/components/kit/dialogs";
import { ChannelsSection } from "@/components/settings/channels";
import { EnforcementSection } from "@/components/settings/enforcement";
import { SettingsForm } from "@/components/settings/form";
import { ProvidersSection } from "@/components/settings/providers";
import { SAVE_ORDER } from "@/components/settings/sections";
import { SignInSection } from "@/components/settings/sign-in";
import { ApiError, api } from "@/lib/api";
import { authClient } from "@/lib/auth/client";
import { CanEditProvider } from "@/lib/can-edit";
import { useFeatures } from "@/lib/features";
import { DEFAULT_SETTINGS, useSettings } from "@/lib/settings-context";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("@/lib/features", () => ({ useFeatures: vi.fn() }));
vi.mock("@/lib/settings-context", async (orig) => ({ ...(await orig<object>()), useSettings: vi.fn() }));
vi.mock("@/lib/auth/client", () => ({
  authClient: { useSession: vi.fn(), changePassword: vi.fn(), admin: { listUsers: vi.fn(), createUser: vi.fn(), setRole: vi.fn(), removeUser: vi.fn(), setUserPassword: vi.fn() } },
}));

const PIHOLE = {
  kind: "pihole", label: "Pi-hole", roles: ["dhcp", "dns"], capabilities: ["reservations", "quarantine"], policies: ["full", "lan_only"], secret_fields: ["password"],
  schema: { type: "object", required: ["url"], properties: { url: { type: "string", title: "Address (URL)" }, password: { type: "string", title: "Password" } } },
};
const UNIFI = { ...PIHOLE, kind: "unifi", label: "UniFi", roles: ["dhcp"], capabilities: ["reservations"], policies: ["full"], secret_fields: [], schema: { type: "object", properties: {} } };
const PI_VIEW = { kind: "pihole", label: "Pi-hole", source: "db", config: { url: "http://10.0.0.2", password: true } };
const CHANNELS = {
  email: { ready: true, values: { host: "smtp.example.com", port: 465, security: "ssl", user: "me", password: true, sender: "a@example.com" } },
  gotify: { ready: false, values: { url: "", token: false } },
};
const PLAN = { to_add: ["a", "b"], to_remove: ["c"], failed: [] };

let gets: Record<string, unknown>;
let put: MockInstance<typeof api.put>;
let post: MockInstance<typeof api.post>;

function show(ui: ReactNode, { dhcp = true } = {}) {
  vi.mocked(useFeatures).mockReturnValue({ features: { providers: dhcp ? { dhcp: { ...PIHOLE, down_since: null } } : {}, notify: {} }, reload: vi.fn() } as never);
  vi.mocked(useSettings).mockReturnValue({ settings: { ...DEFAULT_SETTINGS, sync_mode: "dry-run" }, reload: vi.fn() });
  return render(
    <DialogsProvider>
      <SettingsForm order={SAVE_ORDER} bar={(s) => <><output data-testid="n">{s.changes}</output><button type="button" onClick={s.save}>Save all</button></>}>{ui}</SettingsForm>
    </DialogsProvider>,
  );
}
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label, { selector: "input" }), { target: { value } });
// jsdom has no showModal, so an open dialog counts as hidden there.
const inDialog = (name: string | RegExp) => screen.findByRole("button", { name, hidden: true });
const save = () => userEvent.click(screen.getByRole("button", { name: "Save all" }));

beforeEach(() => {
  gets = { "/providers": { available: [PIHOLE, UNIFI], roles: { dhcp: PI_VIEW, dns: { ...PI_VIEW, shared: true } } }, "/notifications/channels": CHANNELS, "/sync/plan": PLAN, "/auth-settings": { allowed_emails: [], providers: [] } };
  vi.spyOn(api, "get").mockImplementation(async (path: string) => gets[path.split("?")[0]] as never);
  put = vi.spyOn(api, "put").mockResolvedValue(CHANNELS as never);
  post = vi.spyOn(api, "post").mockResolvedValue({} as never);
  Element.prototype.scrollIntoView = vi.fn(); // jsdom has none
});

describe("enforcement", () => {
  it("shows the plan first and writes only after the confirmation", async () => {
    show(<EnforcementSection />);
    await userEvent.click(screen.getByRole("button", { name: /Switch to apply/ }));
    const ok = await inDialog("Confirm apply");
    expect(post).not.toHaveBeenCalled();
    fireEvent.click(ok);
    await waitFor(() => expect(post).toHaveBeenCalledWith("/sync/mode", { mode: "apply" }));
  });

  it("cannot be turned on without a DHCP provider", () => {
    show(<EnforcementSection />, { dhcp: false });
    expect(screen.getByRole<HTMLButtonElement>("button", { name: /Switch to apply/ }).disabled).toBe(true);
  });
});

describe("channels", () => {
  it("sends only what changed", async () => {
    show(<ChannelsSection />);
    await screen.findByLabelText("Sender");
    type("Sender", "b@example.com");
    await save();
    expect(put).toHaveBeenCalledWith("/notifications/channels", { email: { sender: "b@example.com" } });
    await waitFor(() => expect(screen.getByTestId("n").textContent).toBe("0"));
  });

  it("asks for the password again when the server changes, and clears it on request", async () => {
    show(<ChannelsSection />);
    await screen.findByLabelText("Server");
    type("Server", "smtp.other.example");
    await save();
    expect(put).not.toHaveBeenCalled(); // the required password is empty
    type("Server", "smtp.example.com");
    await userEvent.click(screen.getByRole("button", { name: /Clear.*password/i }));
    await save();
    expect(put).toHaveBeenCalledWith("/notifications/channels", { email: { password: "" } });
  });
});

describe("providers", () => {
  it("offers the shared connection for DNS and says what another DHCP provider loses", async () => {
    show(<ProvidersSection />);
    const dns = await screen.findByLabelText<HTMLSelectElement>("Provider for DNS");
    expect(dns.value).toBe("same");
    fireEvent.change(screen.getByLabelText("Provider for DHCP and access"), { target: { value: "unifi" } });
    expect(document.querySelector(".note--warn")?.textContent).toMatch(/UniFi.*dry-run/s);
    await save();
    expect(put).toHaveBeenCalledExactlyOnceWith("/providers/dhcp", { kind: "unifi", config: {} });
  });

  it("wants the saved password again for a new address", async () => {
    show(<ProvidersSection />);
    await screen.findByLabelText("Address (URL)");
    type("Address (URL)", "http://10.0.0.9");
    await save();
    expect(put).not.toHaveBeenCalled();
    type("Password", "new-one");
    await save();
    expect(put).toHaveBeenCalledWith("/providers/dhcp", { kind: "pihole", config: { url: "http://10.0.0.9", password: "new-one" } });
  });

  it("keeps the change and shows the reason when the server refuses it", async () => {
    put.mockRejectedValue(new ApiError(409, "Pi-hole is still serving DHCP"));
    show(<ProvidersSection />);
    fireEvent.change(await screen.findByLabelText("Provider for DHCP and access"), { target: { value: "none" } });
    await save();
    expect((await screen.findByRole("alert")).textContent).toContain("still serving DHCP");
    expect(screen.getByTestId("n").textContent).toBe("1");
  });
});

describe("sign-in and users", () => {
  const session = (id: string, role: string) => vi.mocked(authClient.useSession).mockReturnValue({ data: { user: { id, name: id, role, source: "local" } } } as never);
  beforeEach(() => vi.mocked(authClient.admin.listUsers).mockResolvedValue({ data: { users: [{ id: "root", name: "root", role: "admin", source: "local" }, { id: "guest", name: "guest", role: "user", source: "local" }] } } as never));

  it("locks your own account and asks before deleting another", async () => {
    session("root", "admin");
    vi.mocked(authClient.admin.removeUser).mockResolvedValue({} as never);
    show(<SignInSection />);
    const button = (name: string) => screen.findByRole<HTMLButtonElement>("button", { name, hidden: true });
    expect((await button("Delete: root")).disabled).toBe(true);
    fireEvent.click(await button("Delete: guest"));
    expect(authClient.admin.removeUser).not.toHaveBeenCalled();
    fireEvent.click(await button("Delete"));
    await waitFor(() => expect(authClient.admin.removeUser).toHaveBeenCalledWith({ userId: "guest" }));
  });

  it("shows a read-only account only its own password", () => {
    vi.mocked(authClient.admin.listUsers).mockClear();
    session("guest", "user");
    show(<CanEditProvider value={false}><SignInSection /></CanEditProvider>);
    expect(authClient.admin.listUsers).not.toHaveBeenCalled();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Change password" }).disabled).toBe(false);
  });
});
