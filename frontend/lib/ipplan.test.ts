import { describe, expect, it } from "vitest";

import { blocks, buildCells, inPool, intToIp, ipToInt, parseSubnet, poolUsage, rangeLabel, rangeUsage } from "@/lib/ipplan";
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

describe("buildCells", () => {
  it("maps 256 addresses to groups, devices and reserved slots", () => {
    const cells = buildCells([people], devices, "192.168.1.1");
    expect(cells).toHaveLength(256);
    expect(cells[12].device?.static_ip).toBe("192.168.1.12");
    expect(cells[12].group?.id).toBe(1);
    expect(cells[15].device).toBeNull();
    expect(cells[20].group).toBeNull();
    expect([cells[0].reserved, cells[1].reserved, cells[255].reserved, cells[2].reserved]).toEqual([true, true, true, false]);
  });

  it("covers both halves of a /23, with network and broadcast of the whole subnet", () => {
    const subnet = parseSubnet("192.168.0.0/23");
    const [low, high] = blocks(subnet);
    const wide = makeGroup({ id: 2, range_start: "192.168.0.250", range_end: "192.168.1.5" });
    const a = buildCells([wide], [makeDevice({ static_ip: "192.168.1.3" })], "192.168.0.1", "192.168.0.0/23", low);
    const b = buildCells([wide], [makeDevice({ static_ip: "192.168.1.3" })], "192.168.0.1", "192.168.0.0/23", high);
    expect(a).toHaveLength(256);
    expect(b).toHaveLength(256);
    expect(a[0].reserved).toBe(true); // network
    expect(a[255].reserved).toBe(false); // 192.168.0.255 is a normal address inside a /23
    expect(b[255].reserved).toBe(true); // broadcast
    expect(a[250].group?.id).toBe(2);
    expect(b[3].device?.static_ip).toBe("192.168.1.3");
    expect(b[0].ip).toBe("192.168.1.0");
  });

  it("draws only the 64 addresses of a /26", () => {
    const cells = buildCells([], [], "192.168.1.65", "192.168.1.64/26");
    expect(cells).toHaveLength(64);
    expect(cells[0].ip).toBe("192.168.1.64");
    expect(cells[0].reserved && cells[63].reserved && cells[1].reserved).toBe(true);
  });
});

describe("rangeUsage", () => {
  it("counts static reservations inside the range", () => {
    expect(rangeUsage(people, devices)).toEqual({ used: 1, total: 10 });
  });

  it("labels a range by last octet inside one /24, in full across blocks", () => {
    expect(rangeLabel("192.168.1.10", "192.168.1.19")).toBe(".10–.19");
    expect(rangeLabel("192.168.0.250", "192.168.1.5")).toBe("192.168.0.250–192.168.1.5");
  });
});

describe("guest pool", () => {
  const pool = { start: "192.168.1.200", end: "192.168.1.209" };
  it("tells whether an address is inside a pool, and treats a missing pool as empty", () => {
    expect(["192.168.1.199", "192.168.1.200", "192.168.1.209", "192.168.1.210"].map((ip) => inPool(ip, pool))).toEqual([false, true, true, false]);
    expect(inPool(ipToInt("192.168.1.205"), pool)).toBe(true);
    expect(inPool("192.168.1.200", null)).toBe(false);
  });
  it("counts guests leasing an address inside the pool", () => {
    const guests = [makeDevice({ static_ip: null, last_ip: "192.168.1.201" }), makeDevice({ static_ip: null, last_ip: "192.168.1.245" }),
      makeDevice({ static_ip: null, last_ip: null })];
    expect(poolUsage(pool, guests)).toEqual({ used: 1, total: 10 });
  });
});
