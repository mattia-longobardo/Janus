import { describe, expect, it } from "vitest";

import { lastDay, presenceDays, seenPercent } from "@/components/devices/presence";

const week = (end: string, periods: { start: string; end: string }[]) => ({ start: new Date(Date.parse(end) - 168 * 3_600_000).toISOString(), end, periods });

describe("presenceDays", () => {
  it("puts each hour in its cell of the local day, today last", () => {
    // Thursday 1 October 2026, 12:30 in Rome; seen from 23:10 the evening before to 01:20.
    const days = presenceDays(week("2026-10-01T10:30:00Z", [{ start: "2026-09-30T21:10:00Z", end: "2026-09-30T23:20:00Z" }]), "Europe/Rome");
    expect(days).toHaveLength(7);
    expect(days.map((d) => d.date).at(-1)).toBe("2026-10-01");
    expect(days.at(-1)?.weekday).toBe(3);
    expect(days[5].cells.map((c, h) => (c === "ok" ? h : -1)).filter((h) => h >= 0)).toEqual([23]);
    expect(days[6].cells.slice(0, 3)).toEqual(["ok", "ok", "off"]);
    // 13:00 has not come yet.
    expect(days[6].cells[12]).toBe("off");
    expect(days[6].cells[13]).toBe("none");
  });

  it("counts a lone sighting", () => {
    const at = "2026-10-01T09:15:00Z";
    expect(presenceDays(week("2026-10-01T10:30:00Z", [{ start: at, end: at }]), "UTC")[6].cells[9]).toBe("ok");
  });

  it("survives the clock changes: the hour that is skipped stays empty, the one that repeats is one cell", () => {
    const spring = presenceDays(week("2026-03-29T20:00:00Z", []), "Europe/Rome");
    expect(spring[6].cells[2]).toBe("none");
    expect(spring[6].cells[3]).toBe("off");
    expect(spring[0].cells[0]).toBe("off");
    const seen = "2026-10-25T00:30:00Z"; // 02:30 the first time
    expect(presenceDays(week("2026-10-25T20:00:00Z", [{ start: seen, end: seen }]), "Europe/Rome")[6].cells[2]).toBe("ok");
  });
});

it("draws the last 24 hours, oldest first", () => {
  const cells = lastDay(week("2026-10-01T10:30:00Z", [{ start: "2026-10-01T10:00:00Z", end: "2026-10-01T10:30:00Z" }]));
  expect(cells).toHaveLength(24);
  expect(cells.filter((c) => c === "ok")).toHaveLength(1);
  expect(cells[23]).toBe("ok");
});

it("measures presence over the hours that have passed", () => {
  expect(seenPercent([{ date: "2026-10-01", weekday: 3, cells: ["ok", "off", "off", "ok", "none", "none"] }])).toBe(50);
  expect(seenPercent([])).toBe(0);
});
