import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useEventLog } from "@/components/events/use-event-log";
import { api } from "@/lib/api";

vi.mock("@/lib/devices", () => ({ useDevices: () => ({ devices: [{ id: 1, mac: "00:00:5E:00:53:01", name: "printer" }] }) }));
vi.mock("@/lib/features", () => ({ useFeatures: () => ({ features: {} }) }));

const DAY = 86_400_000;
const ev = (id: number, daysAgo: number, type = "device.new", mac: string | null = null) => ({ id, ts: new Date(Date.now() - daysAgo * DAY).toISOString(), type, mac, payload: {} });
const ids = (r: { current: ReturnType<typeof useEventLog> }) => r.current.days.flatMap((d) => d.events.map((e) => e.id));

describe("useEventLog", () => {
  let get: ReturnType<typeof vi.spyOn>;
  beforeEach(() => { get = vi.spyOn(api, "get").mockResolvedValue([ev(3, 0, "device.new", "00:00:5E:00:53:01"), ev(2, 3), ev(1, 40)]); });

  it("keeps the period, groups by day, and older events come on request", async () => {
    const { result } = renderHook(() => useEventLog({ query: "", kind: "", days: 7 }, "UTC"));
    await waitFor(() => expect(ids(result)).toEqual([3, 2]));
    expect(result.current.days).toHaveLength(2);
    expect(result.current.canLoadOlder).toBe(true);
    act(() => result.current.loadOlder());
    await waitFor(() => expect(ids(result)).toEqual([3, 2, 1]));
    expect(result.current.canLoadOlder).toBe(false);
  });

  it("finds a device by name, and asks the server for a MAC or an exact type", async () => {
    const { result, rerender } = renderHook((f: { query: string; kind: string }) => useEventLog({ ...f, days: 7 }, "UTC"), { initialProps: { query: "PRINT", kind: "" } });
    await waitFor(() => expect(ids(result)).toEqual([3]));
    rerender({ query: "00:00:5e:00:53:01", kind: "device.new" });
    await waitFor(() => expect(get.mock.calls.at(-1)?.[0]).toContain("type=device.new&mac=00%3A00%3A5E%3A00%3A53%3A01"));
  });
});
