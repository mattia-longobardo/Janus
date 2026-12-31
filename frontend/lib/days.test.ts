import { describe, expect, it } from "vitest";

import { hasDay, toggleDay } from "@/lib/days";

describe("days bitmask", () => {
  it("Monday is bit zero", () => {
    expect(hasDay(0b0000001, 0)).toBe(true);
    expect(hasDay(0b0000001, 6)).toBe(false);
  });

  it("toggles days", () => {
    expect(toggleDay(127, 6)).toBe(63);
    expect(toggleDay(63, 6)).toBe(127);
  });
});
