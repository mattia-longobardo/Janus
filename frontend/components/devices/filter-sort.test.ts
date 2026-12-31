import { describe, expect, it } from "vitest";

import { sectionsOf, sortDevices } from "@/components/devices/sort";
import { applyFilter, filterQuery, parseFilter } from "@/components/devices/use-filter";
import { makeDevice, makeGroup } from "@/lib/test-data";

describe("filters in the address", () => {
  it("reads what it writes and drops what it does not know", () => {
    const filter = { q: "tv", s: "issues", a: "lan_only", g: 3, flat: true } as const;
    expect(filterQuery(filter)).toBe("q=tv&s=issues&a=lan_only&g=3&flat=1");
    expect(parseFilter(filterQuery(filter))).toEqual(filter);
    expect(parseFilter("?s=nope&a=guest&g=x")).toEqual({ q: "", s: "all", a: "all", g: "all", flat: false });
  });

  it("finds the devices without a group", () => {
    const list = [makeDevice({ id: "a" }), makeDevice({ id: "b", group_id: null })];
    expect(applyFilter(list, parseFilter("g=none")).map((d) => d.id)).toEqual(["b"]);
  });
});

describe("sortDevices", () => {
  const devices = [
    makeDevice({ id: "off", name: "tv 10", online: false, last_seen: "2026-10-01T08:00:00Z", static_ip: "192.168.1.150" }),
    makeDevice({ id: "on", name: "TV 9", vendor: "Acme", static_ip: "192.168.1.9" }),
  ];
  it("puts online devices, known vendors and natural order first, and flips", () => {
    for (const key of ["status", "seen", "vendor", "name", "ip"] as const) expect(sortDevices(devices, { key, dir: "asc" }).map((d) => d.id), key).toEqual(["on", "off"]);
    expect(sortDevices(devices, { key: "name", dir: "desc" }).map((d) => d.id)).toEqual(["off", "on"]);
    expect(sortDevices(devices, null)).toEqual(devices);
  });
});

it("groups by range order, with pending and ungrouped devices first and no empty section", () => {
  const groups = [makeGroup({ id: 2, range_start: "192.168.1.100" }), makeGroup({ id: 1 }), makeGroup({ id: 3, range_start: "192.168.1.200" })];
  const devices = [makeDevice({ group_id: 2 }), makeDevice({ group_id: 1 }), makeDevice({ group_id: null }), makeDevice({ group_id: null, access: "pending" })];
  expect(sectionsOf(devices, groups).map((s) => s.id)).toEqual(["pending", "none", "1", "2"]);
});
