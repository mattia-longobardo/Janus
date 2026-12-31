import { describe, expect, it } from "vitest";

import { deviceIp, ipSortKey, makeFormat } from "@/lib/format";
import type { Lang } from "@/lib/i18n";
import { translate } from "@/lib/i18n/messages";

const make = (lang: Lang, zone = "Europe/Rome", clock: "24h" | "12h" = "24h") => makeFormat(lang, (key, params) => translate(lang, key, params), zone, clock);

describe("makeFormat", () => {
  const now = Date.parse("2026-10-01T12:00:00Z"); // a Thursday
  const en = make("en");
  const it_ = make("it");

  it("writes dates in the configured zone, language and clock", () => {
    expect(en.dateTime("2026-10-01T03:00:00Z")).toBe("1 Oct 05:00");
    expect(it_.dateTime("2026-10-01T03:00:00Z")).toBe("1 ott 05:00");
    expect(make("en", "UTC").dateTime("2026-10-01T03:00:00Z")).toBe("1 Oct 03:00");
    expect(make("en", "UTC", "12h").time("2026-10-01T15:30:00Z")).toBe("03:30 pm");
    expect(en.dateTime(null)).toBe("—");
  });

  it.each([
    ["2026-10-01T11:59:58Z", "now", "adesso"],
    ["2026-10-01T11:59:30Z", "30 s ago", "30 s fa"],
    ["2026-10-01T11:45:00Z", "15 min ago", "15 min fa"],
    ["2026-10-01T09:00:00Z", "3 h ago", "3 h fa"],
    ["2026-09-28T12:00:00Z", "3 d ago", "3 g fa"],
    [null, "never", "mai"],
  ])("%s is %s", (iso, english, italian) => {
    expect(en.ago(iso, now)).toBe(english);
    expect(it_.ago(iso, now)).toBe(italian);
  });

  it("names the day relative to the calendar of the zone", () => {
    expect(en.when("2026-10-01T22:30:00Z", now)).toBe("tomorrow at 00:30"); // 1 October in UTC, 2 October in Rome
    expect(en.when("2026-10-03T06:00:00Z", now)).toBe("Sat at 08:00");
    expect(it_.day("2026-09-30T12:00:00Z", now)).toBe("Ieri");
  });

  it("describes a mask of days", () => {
    expect([127, 31, 96, 5].map(en.daysMask)).toEqual(["Every day", "Weekdays", "Weekends", "Mon, Wed"]);
    expect(it_.daysMask(5)).toBe("lun, mer");
  });
});

describe("ip helpers", () => {
  it("sorts numerically and prefers the static IP", () => {
    expect(["192.168.1.20", "192.168.1.3", "192.168.1.100"].sort((a, b) => ipSortKey(a) - ipSortKey(b))).toEqual([
      "192.168.1.3", "192.168.1.20", "192.168.1.100",
    ]);
    expect(ipSortKey(null)).toBe(Number.MAX_SAFE_INTEGER);
    expect(deviceIp({ static_ip: "192.168.1.10", last_ip: "192.168.1.170" })).toBe("192.168.1.10");
    expect(deviceIp({ static_ip: null, last_ip: "192.168.1.170" })).toBe("192.168.1.170");
  });
});
