import { describe, expect, it } from "vitest";

import { layoutBoard } from "@/components/board/layout";
import { boardModel, GUESTS_KEY, groupKey } from "@/components/board/model";
import { presenceHours, toHandle } from "@/components/overview/data";
import type { Device, Group, MapLink } from "@/lib/types";

const group = (id: number): Group => ({ id, name: `G${id}`, color: "#3F6FD8", icon: "device" }) as Group;
const device = (id: string, over: Partial<Device> = {}): Device =>
  ({ id, name: id, group_id: 1, access: "authorized", online: true, health: "ok", issues: [], static_ip: null, last_ip: null, first_seen: null, ...over }) as Device;
const link = (source_id: string, target_id: string, kind: MapLink["kind"]): MapLink => ({ id: 0, source_id, target_id, kind, label: null });
const guests = { name: "Guests", look: { icon: "guest", color: null } as const, members: [device("v", { access: "guest", group_id: null })], hours: null };

describe("boardModel", () => {
  it("makes one zone per group plus the guests, without pending devices", () => {
    const { zones } = boardModel({ devices: [device("a"), device("b", { access: "blocked" }), device("p", { access: "pending" })], groups: [group(1), group(2)], guests, links: [], gateway: "192.168.1.1" });
    expect(zones.map((z) => [z.key, z.members.length, z.online, z.blocked])).toEqual([[groupKey(1), 2, 1, 1], [groupKey(2), 0, 0, 0], [GUESTS_KEY, 1, 1, 0]]);
  });

  it("takes switches and access points only from the links of the map", () => {
    const devices = [device("gw", { static_ip: "192.168.1.1" }), device("sw"), device("ap"), device("tv", { online: false }), device("phone")];
    const { hardware } = boardModel({ devices, groups: [group(1)], guests: null, gateway: "192.168.1.1", links: [link("gw", "sw", "wired"), link("sw", "ap", "wired"), link("sw", "tv", "wired"), link("ap", "phone", "wifi")] });
    expect(hardware.map((h) => [h.key, h.kind, h.ports])).toEqual([["gw", "gateway", []], ["sw", "switch", ["ok", "off"]], ["ap", "ap", ["ok"]]]);
  });

  it("still has a gateway when no device has its address", () => {
    expect(boardModel({ devices: [], groups: [], guests: null, links: [], gateway: "192.168.1.1" }).hardware).toEqual([{ key: "gateway", kind: "gateway", device: null, ports: [] }]);
  });
});

describe("layoutBoard", () => {
  const model = (groups: number, perGroup: number) => boardModel({
    groups: Array.from({ length: groups }, (_, i) => group(i + 1)), guests: null, links: [], gateway: "192.168.1.1",
    devices: Array.from({ length: groups * perGroup }, (_, i) => device(`d${i}`, { group_id: (i % groups) + 1 })),
  });

  it.each([[0, 0], [1, 3], [5, 6], [9, 12], [14, 4]])("keeps %i groups inside the board without overlaps", (groups, perGroup) => {
    const { trays, z1 } = layoutBoard(model(groups, perGroup));
    const list = Object.values(trays);
    expect(list).toHaveLength(groups);
    for (const t of list) {
      expect(t.x0).toBeGreaterThanOrEqual(-7.5 - 1e-6);
      expect(t.x1).toBeLessThanOrEqual(7.5 + 1e-6);
      expect(t.z1).toBeLessThan(z1);
    }
    for (const [i, a] of list.entries()) for (const b of list.slice(i + 1)) expect(a.x1 <= b.x0 || b.x1 <= a.x0 || a.z1 <= b.z0 || b.z1 <= a.z0).toBe(true);
  });

  it("counts the devices that have no room", () => {
    const { pins, hidden } = layoutBoard(model(4, 200));
    expect(Object.keys(pins).length + Object.values(hidden).reduce((a, b) => a + b, 0)).toBe(800);
    expect(hidden[groupKey(1)]).toBeGreaterThan(0);
  });
});

it("puts requests first come first and the worst problems on top", () => {
  const { pending, problems } = toHandle([
    device("w", { health: "warning" }), device("late", { access: "pending", first_seen: "2026-01-02" }), device("c", { health: "critical" }), device("early", { access: "pending", first_seen: "2026-01-01" }),
  ]);
  expect(pending.map((d) => d.id)).toEqual(["early", "late"]);
  expect(problems.map((d) => d.id)).toEqual(["c", "w"]);
});

it("says in which hours a device was seen", () => {
  const end = "2026-01-01T04:00:00Z";
  expect(presenceHours({ start: "", end, periods: [{ start: "2026-01-01T01:30:00Z", end: "2026-01-01T02:10:00Z" }] }, 4)).toEqual([false, true, true, false]);
});
