"use client";

import { useMemo } from "react";

import { colorProps } from "@/lib/colors";
import { useDevices } from "@/lib/devices";
import { useFeatures } from "@/lib/features";
import { useT, type Key } from "@/lib/i18n";
import {
  blocks, cellAt, guestPool, intToIp, ipToInt, occupancy, parseSubnet, planRanges, rangeLabel, type Block, type Cell, type Range,
} from "@/lib/ipplan";
import { guestLook } from "@/lib/look";
import { hasCapability } from "@/lib/provider-status";
import { useSettings } from "@/lib/settings-context";
import { stateOf } from "@/lib/status";
import type { Device, Group } from "@/lib/types";
import { useResource } from "@/lib/use-resource";

const NONE: Device[] = [];

/** The subnet, who holds each address, and the words and colours of a cell: the same data for both layouts. */
export function useIpPlan() {
  const t = useT();
  const { settings: { network } } = useSettings();
  const { features } = useFeatures();
  const { devices, data, error, reload, groups, groupsLoaded } = useDevices();
  const groupsRes = useResource<Group[]>("/groups");
  const pool = features?.guests?.enabled ? guestPool(network) : null;
  const guests = useResource<Device[]>(features?.guests?.enabled ? "/devices?access=guest" : null).data ?? NONE;
  const quarantineOn = hasCapability(features, "dhcp", "quarantine");
  const guestColor = guestLook(features).color;

  const model = useMemo(() => {
    const subnet = parseSubnet(network.subnet, network.gateway);
    const gateway = ipToInt(network.gateway);
    const ranges = planRanges(groups, guestPool({ guest_start: pool?.start ?? "", guest_end: pool?.end ?? "" }), quarantineOn ? { start: network.quarantine_start, end: network.quarantine_end } : null);
    const taken = occupancy([...devices, ...guests]);
    const list = blocks(subnet);
    const addresses = [...taken.keys()].filter((a) => a >= subnet.network && a <= subnet.broadcast);
    const count = (start: number, end: number) => addresses.filter((a) => start <= a && a <= end).length;
    const info = list.map((block) => ({ block, used: count(block.start, block.end), ranges: ranges.filter((r) => r.start <= block.end && r.end >= block.start) }));
    return {
      subnet, gateway, ranges, blocks: list, info, used: addresses.length,
      home: list.find((b) => b.start <= gateway && gateway <= b.end) ?? list[0],
      usage: (r: Range) => ({ used: count(r.start, r.end), size: r.end - r.start + 1 }),
      cell: (addr: number) => cellAt(addr, subnet, gateway, ranges, taken),
    };
  }, [network, groups, devices, guests, pool?.start, pool?.end, quarantineOn]);

  const rangeName = (r: Range) => (r.kind === "group" ? r.group!.name : t(r.kind === "guests" ? "common.guests" : "common.quarantine"));
  const zoneName = (c: Cell) => (c.range && c.zone === "range" ? rangeName(c.range) : c.zone === "infra" ? t("common.infrastructure") : t(`ipplan.zone.${c.zone as "none"}` satisfies Key));
  const stateName = (c: Cell) => c.device && t(`common.state.${stateOf(c.device)}`);
  return {
    ...model, devices, groups,
    loaded: data !== undefined && groupsLoaded,
    error: error ?? groupsRes.error,
    reload: () => { void reload(); void groupsRes.reload(); },
    cidr: `${intToIp(model.subnet.network)}/${model.subnet.prefix}`,
    cells: (b: Block) => Array.from({ length: b.end - b.start + 1 }, (_, i) => model.cell(b.start + i)),
    rangeName,
    rangeText: (r: Range) => (model.blocks.length === 1 ? rangeLabel(intToIp(r.start), intToIp(r.end)) : `${intToIp(r.start)}–${intToIp(r.end)}`),
    zoneName, stateName,
    /** What a screen reader says for a cell. */
    cellName: (c: Cell) => [
      c.ip, zoneName(c), c.device ? `${c.device.name}, ${stateName(c)}` : ["net", "bcast", "gateway"].includes(c.zone) ? "" : t("ipplan.freeLow"), c.reserved ? t("ipplan.reservedLow") : "",
    ].filter(Boolean).join(", "),
    /** data-g gives the colour of the range. */
    rangeProps: (r: Range) => (r.kind === "quarantine" ? { "data-g": "infra" } : colorProps(r.kind === "guests" ? guestColor : r.group!.color)),
  };
}

export type IpPlan = ReturnType<typeof useIpPlan>;

/** The zone names the styles know. */
export function zoneOf(c: Cell): string | undefined {
  if (c.zone === "gateway" || c.zone === "infra") return "infra";
  if (c.zone !== "range") return c.zone;
  return c.range!.kind === "quarantine" ? "quar" : "group";
}

/** Keeps the choice in the address bar without a navigation, so a reload or a shared link shows the same. */
export function writeUrl(values: Record<string, string | null>): void {
  const url = new URL(window.location.href);
  for (const [key, value] of Object.entries(values)) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  window.history.replaceState(null, "", url);
}
