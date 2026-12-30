import { describe, expect, it } from "vitest";

import { kindOf } from "@/components/map3d/kinds";

const dev = (name: string, group_id: number | null = null, extra: object = {}) => ({ name, hostname: "", dhcp_hostname: null, vendor: null, group_id, ...extra });
const groups = [{ id: 1, icon: "server" }, { id: 2, icon: "zap" }, { id: 3, icon: "printer" }];

describe("kindOf", () => {
  it("reads the device name, with separators and case ignored", () => {
    expect(kindOf(dev("AP_LIVING"), groups)).toBe("router");
    expect(kindOf(dev("LAPTOP_A"), groups)).toBe("laptop");
    expect(kindOf(dev("PLUG_KITCHEN"), groups)).toBe("plug");
    expect(kindOf(dev("Apple TV bedroom"), groups)).toBe("cast");
    expect(kindOf(dev("tv-living"), groups)).toBe("tv");
    expect(kindOf(dev("doorbell-cam"), groups)).toBe("doorbell");
  });

  it("falls back to the DHCP hostname, then to the group icon, then to unknown", () => {
    expect(kindOf(dev("Mystery", null, { dhcp_hostname: "Galaxy-S24" }), groups)).toBe("phone");
    expect(kindOf(dev("Box", 1), groups)).toBe("server");
    expect(kindOf(dev("Box", 2), groups)).toBe("plug");
    expect(kindOf(dev("Box", 3), groups)).toBe("unknown");
    expect(kindOf(dev("Box"), groups)).toBe("unknown");
  });
});
