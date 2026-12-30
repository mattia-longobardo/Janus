import { describe, expect, it } from "vitest";

import { dayLabel, groupByDay, timeOfDay } from "@/lib/event-days";
import type { EventItem } from "@/lib/types";

const ev = (id: number, ts: string): EventItem => ({ id, ts, type: "device.new", mac: null, payload: {} }) as EventItem;
const now = new Date("2026-12-30T10:00:00Z");

describe("groupByDay", () => {
  it("splits newest-first events into days of the configured zone", () => {
    const days = groupByDay([ev(3, "2026-12-30T08:00:00Z"), ev(2, "2026-12-29T23:30:00Z"), ev(1, "2026-12-27T12:00:00Z")], "Europe/Rome", now);
    // 23:30 UTC on the 29th is already the 30th in Rome.
    expect(days.map((d) => [d.label, d.events.map((e) => e.id)])).toEqual([
      ["Today", [3, 2]],
      ["Sun, 27 Dec 2026", [1]],
    ]);
  });

  it("names yesterday and formats the time of day", () => {
    expect(dayLabel("2026-12-29", "UTC", now)).toBe("Yesterday");
    expect(timeOfDay("2026-12-30T08:05:00Z", "UTC", "24h")).toBe("08:05");
  });
});
