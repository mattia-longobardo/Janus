import { describe, expect, it } from "vitest";

import { busiest, domainLines, mergeBuckets, searchDomains, sortDomains, type DnsDomainRow } from "@/lib/dns-types";

const rows: DnsDomainRow[] = [
  { domain: "b.example.org", base: "example.org", count: 5, blocked: false, last_seen: "2026-10-01T10:00:00+02:00" },
  { domain: "ads.tracker.net", base: "tracker.net", count: 9, blocked: true, last_seen: "2026-10-01T09:00:00+02:00" },
  { domain: "a.example.org", base: "example.org", count: 1, blocked: false, last_seen: null },
];

describe("dns helpers", () => {
  it("sorts by any column", () => {
    expect(sortDomains(rows, "count", "desc").map((r) => r.count)).toEqual([9, 5, 1]);
    expect(sortDomains(rows, "domain", "asc")[0].domain).toBe("a.example.org");
    expect(sortDomains(rows, "last_seen", "desc")[0].domain).toBe("b.example.org");
  });

  it("searches without caring about case", () => {
    expect(searchDomains(rows, " EXAMPLE ")).toHaveLength(2);
    expect(searchDomains(rows, "")).toHaveLength(3);
  });

  it("adds the blocked domains that did not make the list of the most requested", () => {
    const data = { domains: rows, blocked_domains: [{ domain: "ads.tracker.net", count: 9 }, { domain: "rare.example.net", count: 1 }], base_domains: [] };
    expect(domainLines(data, "blocked").map((r) => [r.domain, r.last_seen])).toEqual([["ads.tracker.net", rows[1].last_seen], ["rare.example.net", null]]);
  });

  it("joins the lines of a base domain, and does not guess what it cannot know", () => {
    const base_domains = [{ domain: "example.org", count: 6 }, { domain: "tracker.net", count: 9 }, { domain: "example.net", count: 1 }];
    expect(domainLines({ domains: rows, blocked_domains: [], base_domains }, "base")).toEqual([
      { domain: "example.org", count: 6, blocked: false, last_seen: rows[0].last_seen },
      { domain: "tracker.net", count: 9, blocked: true, last_seen: rows[1].last_seen },
      { domain: "example.net", count: 1, blocked: null, last_seen: null },
    ]);
  });

  it("finds the busiest bucket", () => {
    expect(busiest([{ start: "a", total: 2, blocked: 0 }, { start: "b", total: 7, blocked: 1 }])?.start).toBe("b");
    expect(busiest([{ start: "a", total: 0, blocked: 0 }])).toBeNull();
  });

  it("joins buckets to fit, without losing queries", () => {
    const week = Array.from({ length: 168 }, (_, i) => ({ start: String(i), total: 2, blocked: 1 }));
    const bars = mergeBuckets(week, 36);
    expect(bars.length).toBeLessThanOrEqual(36);
    expect(bars.reduce((n, b) => n + b.total, 0)).toBe(336);
    expect(bars[1].start).toBe("5");
    expect(mergeBuckets(week, 168)).toEqual(week);
  });
});
