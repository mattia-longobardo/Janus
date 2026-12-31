import { describe, expect, it } from "vitest";

import { nextScanIn } from "@/lib/use-now";

describe("nextScanIn", () => {
  const last = "2026-10-01T10:00:00Z";
  const at = (s: number) => Date.parse(last) + s * 1000;
  it("counts down to the next sweep", () => {
    expect(nextScanIn(last, 60, at(12))).toBe(48);
    expect(nextScanIn(last, 600, at(0))).toBe(600);
  });
  it("is zero once the sweep is due and handles missing data", () => {
    expect(nextScanIn(last, 60, at(61))).toBe(0);
    expect(nextScanIn(null, 60, at(0))).toBeNull();
  });
});
