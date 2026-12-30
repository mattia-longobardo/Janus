import { describe, expect, it } from "vitest";

import { isAdmin } from "@/lib/auth/roles";

describe("isAdmin", () => {
  it("reads better-auth role lists", () => {
    expect(isAdmin("admin")).toBe(true);
    expect(isAdmin("user,admin")).toBe(true);
    expect(isAdmin("user")).toBe(false);
    expect(isAdmin("administrator")).toBe(false);
    expect(isAdmin(null)).toBe(false);
  });
});
