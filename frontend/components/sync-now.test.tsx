import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SyncNow } from "@/components/sync-now";
import { api } from "@/lib/api";
import { authClient } from "@/lib/auth/client";
import { useFeatures } from "@/lib/features";
import { DEFAULT_SETTINGS, useSettings } from "@/lib/settings-context";

vi.mock("@/lib/auth/client", () => ({ authClient: { useSession: vi.fn() } }));
vi.mock("@/lib/features", () => ({ useFeatures: vi.fn() }));
vi.mock("@/lib/settings-context", async (orig) => ({ ...(await orig<object>()), useSettings: vi.fn() }));

const DIFF = { to_add: ["a", "b"], to_remove: ["c"], failed: [] };

function setup({ role = "admin", mode = "apply", reservations = true }: { role?: string; mode?: "apply" | "dry-run"; reservations?: boolean } = {}) {
  vi.mocked(authClient.useSession).mockReturnValue({ data: { user: { id: "u", role } } } as never);
  vi.mocked(useFeatures).mockReturnValue({ features: { providers: { dhcp: { capabilities: reservations ? ["reservations"] : [] } } } } as never);
  vi.mocked(useSettings).mockReturnValue({ settings: { ...DEFAULT_SETTINGS, sync_mode: mode }, reload: vi.fn() });
}

beforeEach(() => vi.restoreAllMocks());

describe("SyncNow", () => {
  it("is hidden from non-admins and without a reservations provider", () => {
    setup({ role: "user" });
    expect(render(<SyncNow />).container.textContent).toBe("");
    setup({ reservations: false });
    expect(render(<SyncNow />).container.textContent).toBe("");
  });

  it("applies the diff in apply mode", async () => {
    setup();
    const post = vi.spyOn(api, "post").mockResolvedValue(DIFF);
    render(<SyncNow />);
    await userEvent.click(screen.getByRole("button", { name: "Sync now" }));
    expect(post).toHaveBeenCalledWith("/sync/apply");
    expect(await screen.findByText("Synced: 2 to add, 1 to remove.")).toBeTruthy();
  });

  it("never writes in dry-run: shows the plan and how to enable writes", async () => {
    setup({ mode: "dry-run" });
    const post = vi.spyOn(api, "post");
    vi.spyOn(api, "get").mockResolvedValue(DIFF);
    render(<SyncNow />);
    await userEvent.click(screen.getByRole("button", { name: "Preview sync" }));
    expect(post).not.toHaveBeenCalled();
    expect(await screen.findByText(/Dry-run: nothing was written\. The provider would get 2 to add, 1 to remove\./)).toBeTruthy();
  });
});
