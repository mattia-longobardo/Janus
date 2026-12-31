import { describe, expect, it } from "vitest";

import { blocks, cellAt, findAddress, intToIp, ipToInt, nextAddress, occupancy, parseSubnet, planRanges, rangeLabel, rangeUsage } from "@/lib/ipplan";
import { makeDevice, makeGroup } from "@/lib/test-data";

const people = makeGroup({ id: 1, range_start: "192.168.1.10", range_end: "192.168.1.19" });
const devices = [makeDevice({ static_ip: "192.168.1.12" }), makeDevice({ static_ip: null, last_ip: "192.168.1.15" })];

describe("addresses", () => {
  it("converts between dotted and integer form and rejects junk", () => {
    expect(ipToInt("192.168.1.10")).toBe(3232235786);
    expect(intToIp(3232235786)).toBe("192.168.1.10");
    expect(intToIp(ipToInt("255.255.255.255"))).toBe("255.255.255.255");
    expect(ipToInt("192.168.1")).toBeNaN();
    expect(ipToInt("192.168.1.256")).toBeNaN();
  });

  it("parses a subnet and falls back to the gateway's /24", () => {
    expect(parseSubnet("192.168.0.77/23")).toMatchObject({ network: ipToInt("192.168.0.0"), broadcast: ipToInt("192.168.1.255"), size: 512 });
    expect(parseSubnet("garbage", "10.0.5.1")).toMatchObject({ network: ipToInt("10.0.5.0"), prefix: 24, size: 256 });
  });
});

describe("blocks", () => {
  it.each([
    ["10.0.0.0/16", 256, "10.0.255.0/24"],
    ["192.168.0.0/23", 2, "192.168.1.0/24"],
    ["192.168.1.0/24", 1, "192.168.1.0/24"],
    ["192.168.1.64/26", 1, "192.168.1.64/26"],
    ["192.168.1.4/30", 1, "192.168.1.4/30"],
  ])("splits %s into %i block(s) of at most a /24", (cidr, count, last) => {
    const list = blocks(parseSubnet(cidr));
    expect(list).toHaveLength(count);
    expect(list.at(-1)?.label).toBe(last);
  });
});

function plan(cidr: string, gateway: string, groups = [people], held = devices) {
  const subnet = parseSubnet(cidr);
  const ranges = planRanges(groups, { start: "192.168.1.200", end: "192.168.1.209" }, { start: "192.168.1.240", end: "192.168.1.254" });
  const taken = occupancy(held);
  return (ip: string) => cellAt(ipToInt(ip), subnet, ipToInt(gateway), ranges, taken);
}

describe("cellAt", () => {
  it("tells the zone of every kind of address", () => {
    const at = plan("192.168.1.0/24", "192.168.1.1", [people], [...devices, makeDevice({ static_ip: "192.168.1.5", group_id: null })]);
    expect(["0", "1", "5", "12", "50", "201", "241", "255"].map((o) => at(`192.168.1.${o}`).zone)).toEqual(["net", "gateway", "infra", "range", "none", "range", "range", "bcast"]);
    expect(["12", "201", "241"].map((o) => at(`192.168.1.${o}`).range?.kind)).toEqual(["group", "guests", "quarantine"]);
  });

  it("uses network and broadcast of the whole subnet, so a .255 inside a /23 is a normal address", () => {
    const wide = makeGroup({ id: 2, range_start: "192.168.0.250", range_end: "192.168.1.5" });
    const at = plan("192.168.0.0/23", "192.168.0.1", [wide]);
    expect([at("192.168.0.0").zone, at("192.168.0.255").zone, at("192.168.1.0").zone, at("192.168.1.255").zone]).toEqual(["net", "range", "range", "bcast"]);
  });

  it("knows the edges of a /30", () => {
    const at = plan("192.168.1.4/30", "192.168.1.5", []);
    expect(["4", "5", "6", "7"].map((o) => at(`192.168.1.${o}`).zone)).toEqual(["net", "gateway", "none", "bcast"]);
  });
});

describe("occupancy", () => {
  it("puts reservations before leases and forgets leases of offline devices", () => {
    const lent = makeDevice({ name: "lent", static_ip: null, last_ip: "192.168.1.201" });
    const taken = occupancy([lent, makeDevice({ name: "owner", static_ip: "192.168.1.202", last_ip: "192.168.1.201" }), makeDevice({ static_ip: null, last_ip: "192.168.1.203", online: false })]);
    expect(taken.get(ipToInt("192.168.1.201"))).toMatchObject({ device: { name: "lent" }, reserved: false });
    expect(taken.get(ipToInt("192.168.1.202"))).toMatchObject({ device: { name: "owner" }, reserved: true });
    expect(taken.has(ipToInt("192.168.1.203"))).toBe(false);
    expect(rangeUsage("192.168.1.200", "192.168.1.209", taken)).toEqual({ used: 2, total: 10 });
  });
});

describe("findAddress", () => {
  it.each([
    ["192.168.1.0/24", "40", "192.168.1.40"], ["192.168.1.0/24", " 192.168.1.40 ", "192.168.1.40"], ["192.168.1.64/26", "70", "192.168.1.70"],
    ["192.168.1.64/26", "10", null], ["10.0.0.0/16", "10.0.7.9", "10.0.7.9"], ["10.0.0.0/16", "40", null], ["10.0.0.0/16", "10.1.0.1", null], ["192.168.1.0/24", "", null], ["192.168.1.0/24", "x", null],
  ])("%s: %j → %s", (cidr, text, ip) => {
    const addr = findAddress(text, parseSubnet(cidr));
    expect(addr === null ? null : intToIp(addr)).toBe(ip);
  });
});

describe("nextAddress", () => {
  it("moves by cell, row and page and stays inside the block", () => {
    const [block] = blocks(parseSubnet("192.168.1.0/24"));
    const go = (key: string, at: number, ctrl = false) => { const next = nextAddress(key, ctrl, block.start + at, block); return next === null ? null : next - block.start; };
    expect([go("ArrowRight", 0), go("ArrowLeft", 0), go("ArrowDown", 3), go("ArrowUp", 3), go("Home", 20), go("End", 20), go("PageDown", 0), go("PageDown", 250)]).toEqual([1, 0, 19, 3, 16, 31, 64, 250]);
    expect([go("Home", 200, true), go("End", 2, true), go("a", 0)]).toEqual([0, 255, null]);
  });
  it("ends the only row of a /30 at its last address", () => {
    const [block] = blocks(parseSubnet("192.168.1.4/30"));
    expect(nextAddress("End", false, block.start, block)).toBe(block.end);
  });
});

it("labels a range by last octet inside one /24, in full across blocks", () => {
  expect(rangeLabel("192.168.1.10", "192.168.1.19")).toBe(".10–.19");
  expect(rangeLabel("192.168.1.10", "192.168.1.10")).toBe(".10");
  expect(rangeLabel("192.168.0.250", "192.168.1.5")).toBe("192.168.0.250–192.168.1.5");
});
