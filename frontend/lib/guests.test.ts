import { describe, expect, it } from "vitest";

import { makeFormat } from "@/lib/format";
import { describeExpiry, expiresSoon, extendedExpiry, sortGuests } from "@/lib/guests";
import type { T } from "@/lib/i18n";
import { translate } from "@/lib/i18n/messages";
import { makeDevice } from "@/lib/test-data";

const NOW = Date.parse("2026-10-03T10:00:00Z");
const t: T = (key, params) => translate("en", key, params);
const format = makeFormat("en", t, "Europe/Rome", "24h");
const guest = (over = {}) => ({ ...makeDevice({ access: "guest" }), guest_since: "2026-10-03T08:00:00Z",
  guest_expires_at: null, effective_expires_at: null, expiry_source: null, ...over });

const says = (at: string | null, now = NOW) => describeExpiry(guest({ effective_expires_at: at }), now, t, format);

describe("describeExpiry", () => {
  it("counts down in the last day", () => {
    expect(says(null)).toBe("never");
    expect(says("2026-10-03T13:00:00Z")).toBe("in 3 h");
    expect(says("2026-10-03T10:20:00Z")).toBe("in 20 min");
    expect(says("2026-10-03T09:00:00Z")).toBe("expired");
  });
  it("then says the day and time in Janus' zone, also across a clock change", () => {
    expect(says("2026-10-04T12:00:00Z")).toBe("tomorrow at 14:00");
    // 00:30 on 25 Oct in Rome: the day is 25 h long, so now + 24 h is still the 25th.
    expect(says("2026-10-26T11:00:00Z", Date.parse("2026-10-24T22:30:00Z"))).toBe("tomorrow at 12:00");
    expect(says("2026-10-13T21:59:59Z")).toBe("13 Oct at 23:59");
  });
  it("is soon under 24 hours", () => {
    expect(expiresSoon(guest({ effective_expires_at: "2026-10-04T09:59:00Z" }), NOW)).toBe(true);
    expect(expiresSoon(guest({ effective_expires_at: "2026-10-04T10:01:00Z" }), NOW)).toBe(false);
    expect(expiresSoon(guest(), NOW)).toBe(false);
  });
});

describe("extendedExpiry", () => {
  it("adds to the current expiry, or to now when it is over", () => {
    expect(extendedExpiry(guest({ effective_expires_at: "2026-10-03T12:00:00Z" }), 2, NOW).expires_at).toBe("2026-10-03T14:00:00.000Z");
    expect(extendedExpiry(guest({ effective_expires_at: "2026-10-03T08:00:00Z" }), 2, NOW).expires_at).toBe("2026-10-03T12:00:00.000Z");
  });
});

describe("sortGuests", () => {
  it("puts the soonest first and never-expiring last", () => {
    const a = guest({ id: "a", effective_expires_at: "2026-10-05T00:00:00Z" });
    const b = guest({ id: "b" });
    const c = guest({ id: "c", effective_expires_at: "2026-10-04T00:00:00Z" });
    expect(sortGuests([a, b, c]).map((g) => g.id)).toEqual(["c", "a", "b"]);
  });
});
