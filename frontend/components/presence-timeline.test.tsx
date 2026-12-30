import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PresenceTimeline, layout } from "@/components/presence-timeline";
import { useResource } from "@/lib/use-resource";

vi.mock("@/lib/use-resource", () => ({ useResource: vi.fn() }));

const RANGE = { start: "2026-10-01T00:00:00Z", end: "2026-10-02T00:00:00Z" };

describe("layout", () => {
  it("places periods as shares of the range and sums the time seen", () => {
    const { segments, share } = layout({
      ...RANGE,
      periods: [
        { start: "2026-10-01T06:00:00Z", end: "2026-10-01T12:00:00Z" },
        { start: "2026-10-01T18:00:00Z", end: "2026-10-02T00:00:00Z" },
      ],
    });
    expect(segments.map((s) => [s.left, s.width])).toEqual([
      [0.25, 0.25],
      [0.75, 0.25],
    ]);
    expect(share).toBe(0.5);
  });

  it("keeps a lone sighting visible without counting it as time seen", () => {
    const { segments, share } = layout({ ...RANGE, periods: [{ start: "2026-10-01T12:00:00Z", end: "2026-10-01T12:00:00Z" }] });
    expect(segments[0].width).toBeGreaterThan(0);
    expect(share).toBe(0);
  });
});

describe("PresenceTimeline", () => {
  beforeEach(() => vi.mocked(useResource).mockReset());

  it("asks for the chosen period and draws one bar per period", async () => {
    vi.mocked(useResource).mockReturnValue({
      data: { ...RANGE, periods: [{ start: "2026-10-01T06:00:00Z", end: "2026-10-01T12:00:00Z" }] },
    } as never);
    render(<PresenceTimeline deviceId="d1" />);
    expect(vi.mocked(useResource).mock.calls[0][0]).toBe("/devices/d1/presence?hours=24");
    expect(screen.getAllByTestId("presence-period")).toHaveLength(1);
    expect(screen.getByText(/seen 25% of the time · 1 period/)).toBeTruthy();
    await userEvent.selectOptions(screen.getByLabelText("Presence period"), "168");
    expect(vi.mocked(useResource).mock.lastCall?.[0]).toBe("/devices/d1/presence?hours=168");
  });

  it("says when the device was not seen", () => {
    vi.mocked(useResource).mockReturnValue({ data: { ...RANGE, periods: [] } } as never);
    render(<PresenceTimeline deviceId="d1" />);
    expect(screen.getByText("not seen in this period")).toBeTruthy();
  });
});
