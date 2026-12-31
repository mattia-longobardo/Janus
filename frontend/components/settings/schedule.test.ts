import { describe, expect, it } from "vitest";

import { nextRun, zoneLabel } from "@/components/settings/schedule";

describe("zoneLabel", () => {
  it("adds the current UTC offset", () => {
    expect(zoneLabel("Europe/Rome", new Date("2026-10-01T10:00:00Z"))).toBe("Europe/Rome (UTC+02:00)");
    expect(zoneLabel("Europe/Rome", new Date("2026-12-01T10:00:00Z"))).toBe("Europe/Rome (UTC+01:00)");
    expect(zoneLabel("UTC", new Date("2026-10-01T10:00:00Z"))).toBe("UTC (UTC+00:00)");
  });
});

describe("nextRun", () => {
  const thursday = new Date("2026-10-01T02:00:00Z"); // 04:00 in Rome
  const next = (mask: number, start: string, at = thursday) => nextRun(mask, start, "Europe/Rome", at)?.toISOString();
  it("finds the next slot in the configured zone", () => {
    expect(next(127, "05:00")).toBe("2026-10-01T03:00:00.000Z");
    expect(next(127, "03:00")).toBe("2026-10-02T01:00:00.000Z");
    expect(next(96, "05:00")).toBe("2026-10-03T03:00:00.000Z");
    expect(next(0, "05:00")).toBeUndefined();
  });
  it("follows the clock when daylight saving time ends", () => {
    expect(next(127, "05:00", new Date("2026-10-24T10:00:00Z"))).toBe("2026-10-25T04:00:00.000Z");
  });
});
