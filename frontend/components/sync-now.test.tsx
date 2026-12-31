import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SyncNow } from "@/components/sync-now";
import { api } from "@/lib/api";
import { CanEditProvider } from "@/lib/can-edit";
import { useFeatures } from "@/lib/features";
import { DEFAULT_SETTINGS, useSettings } from "@/lib/settings-context";

vi.mock("@/lib/features", () => ({ useFeatures: vi.fn() }));
vi.mock("@/lib/settings-context", async (orig) => ({ ...(await orig<object>()), useSettings: vi.fn() }));

const DIFF = { to_add: ["a", "b"], to_remove: ["c"], failed: [] };

function setup({ admin = true, mode = "apply", reservations = true }: { admin?: boolean; mode?: "apply" | "dry-run"; reservations?: boolean } = {}) {
  vi.mocked(useFeatures).mockReturnValue({ features: { providers: { dhcp: { capabilities: reservations ? ["reservations"] : [] } } } } as never);
  vi.mocked(useSettings).mockReturnValue({ settings: { ...DEFAULT_SETTINGS, sync_mode: mode }, reload: vi.fn() });
  return render(<CanEditProvider value={admin}><SyncNow /></CanEditProvider>);
}

beforeEach(() => vi.restoreAllMocks());

describe("SyncNow", () => {
  it("is hidden from read-only accounts and without a reservations provider", () => {
    expect(setup({ admin: false }).container.textContent).toBe("");
    expect(setup({ reservations: false }).container.textContent).toBe("");
  });

  it("applies in apply mode and says what changed", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue(DIFF);
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Sync now" }));
    expect(post).toHaveBeenCalledWith("/sync/apply");
    expect(await screen.findByText(/2 added, 1 removed/)).toBeTruthy();
  });

  it("never writes in dry-run: only reads the plan", async () => {
    const post = vi.spyOn(api, "post");
    const get = vi.spyOn(api, "get").mockResolvedValue(DIFF);
    setup({ mode: "dry-run" });
    await userEvent.click(screen.getByRole("button", { name: "Preview sync" }));
    expect(get).toHaveBeenCalledWith("/sync/plan");
    expect(post).not.toHaveBeenCalled();
  });
});
