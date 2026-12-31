import { describe, expect, it } from "vitest";

import { ancestors, uplinks, visibleIds } from "@/components/map/tree";
import { topology } from "@/lib/map-layout";
import { makeDevice, makeGroup } from "@/lib/test-data";
import type { MapLink } from "@/lib/types";

const GATEWAY = "192.168.1.1";
const groups = [makeGroup({ id: 1, icon: "wifi" }), makeGroup({ id: 2, icon: "device" })];
const device = (id: string, group_id: number | null, last_ip = "192.168.1.50") => makeDevice({ id, group_id, static_ip: null, last_ip });
const devices = [device("gw", null, GATEWAY), device("ap", 1), device("tv", 2), device("phone", 2), device("watch", 2), device("lost", 2), device("lost2", 2)];
const link = (id: number, source_id: string, target_id: string, kind: "wired" | "wifi"): MapLink => ({ id, source_id, target_id, kind, label: null });
const links = [link(1, "ap", "tv", "wired"), link(2, "phone", "ap", "wifi"), link(3, "phone", "watch", "wifi"), link(4, "lost", "lost2", "wifi"), link(5, "lost2", "lost", "wifi")];
const topo = topology(devices, groups, GATEWAY, links);
const up = uplinks(devices, links, topo);

describe("uplinks", () => {
  it("follows wired and Wi-Fi links away from the gateway, whichever end was saved first", () => {
    expect(up.get("ap")).toEqual({ parentId: "gw", link: null });
    expect(up.get("tv")?.parentId).toBe("ap");
    expect(up.get("phone")).toEqual({ parentId: "ap", link: links[1] });
    expect(ancestors("watch", up)).toEqual(["phone", "ap", "gw"]);
  });

  it("hangs an access point from the one it repeats over Wi-Fi", () => {
    const mesh = [...devices, device("ap2", 1)];
    const wifi = [link(9, "ap", "ap2", "wifi")];
    expect(uplinks(mesh, wifi, topology(mesh, groups, GATEWAY, wifi)).get("ap2")?.parentId).toBe("ap");
  });

  it("never makes a loop out of links that point at each other", () => {
    expect(up.get("lost2")?.parentId).toBe("lost");
    expect(up.has("lost")).toBe(false);
  });
});

describe("visibleIds", () => {
  const visible = (filter: Parameters<typeof visibleIds>[3]) => [...visibleIds(devices, up, topo.role, filter)].sort();

  it("keeps the chain to the gateway of every match", () => {
    expect(visible({ link: "wired", groupId: null })).toEqual(["ap", "gw", "tv"]);
    expect(visible({ link: "wifi", groupId: null })).toEqual(["ap", "gw", "lost", "lost2", "phone", "watch"]);
    expect(visible({ link: "all", groupId: 1 })).toEqual(["ap", "gw"]);
  });
});
