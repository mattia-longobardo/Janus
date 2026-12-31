import { describe, expect, it } from "vitest";

import { filterDevices, type StateFilter } from "@/lib/filter";
import { makeDevice } from "@/lib/test-data";

const devices = [
  makeDevice({ id: "a", name: "LAPTOP_A", group_id: 1, static_ip: "192.168.1.10" }),
  makeDevice({ id: "b", name: "TV_SALA", group_id: 2, static_ip: "192.168.1.155", mac: "00:00:5E:00:53:20", vendor: "Samsung" }),
  makeDevice({ id: "c", name: "Unknown", group_id: null, static_ip: null, access: "pending", last_ip: "192.168.1.243" }),
];

describe("filterDevices", () => {
  it("searches name, IP, MAC and vendor case-insensitively", () => {
    expect(filterDevices(devices, { query: "tv_", groupId: "all", access: "all", state: "all" }).map((d) => d.id)).toEqual(["b"]);
    expect(filterDevices(devices, { query: "53:20", groupId: "all", access: "all", state: "all" }).map((d) => d.id)).toEqual(["b"]);
    expect(filterDevices(devices, { query: "samsung", groupId: "all", access: "all", state: "all" }).map((d) => d.id)).toEqual(["b"]);
    expect(filterDevices(devices, { query: ".243", groupId: "all", access: "all", state: "all" }).map((d) => d.id)).toEqual(["c"]);
  });

  it("filters by group and access and sorts by IP", () => {
    expect(filterDevices(devices, { query: "", groupId: 2, access: "all", state: "all" }).map((d) => d.id)).toEqual(["b"]);
    expect(filterDevices(devices, { query: "", groupId: "all", access: "pending", state: "all" }).map((d) => d.id)).toEqual(["c"]);
    expect(filterDevices(devices, { query: "", groupId: "all", access: "all", state: "all" }).map((d) => d.id)).toEqual(["a", "b", "c"]);
  });

  it("filters by status and by the special lists", () => {
    const hours = { state: "out" as const, in_hours: false, changes_at: null, applies_by: null, written: true };
    const list = [makeDevice({ id: "on" }), makeDevice({ id: "off", online: false }), makeDevice({ id: "down", access: "blocked" }), makeDevice({ id: "bad", health: "warning" }), makeDevice({ id: "out", hours })];
    const ids = (state: StateFilter) => filterDevices(list, { query: "", groupId: "all", access: "all", state }).map((d) => d.id).sort();
    expect(ids("offline")).toEqual(["off"]);
    expect(ids("blocked")).toEqual(["down"]);
    expect(ids("issues")).toEqual(["bad"]);
    expect(ids("out")).toEqual(["out"]);
  });
});
