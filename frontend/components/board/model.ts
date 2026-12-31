import { deviceIp } from "@/lib/format";
import { groupLook, type Look } from "@/lib/look";
import { stateOf, type State } from "@/lib/status";
import type { Device, Group, Hours, MapLink } from "@/lib/types";

/** One tray on the board: a group, or the guests. */
export interface Zone {
  key: string;
  name: string;
  look: Look;
  members: Device[];
  online: number;
  blocked: number;
  hours: Hours | null;
  group: Group | null;
}

export type HardwareKind = "gateway" | "switch" | "ap";
/** Real infrastructure on top of the board. `device` is null for a gateway Janus has no device for. */
export interface Hardware {
  key: string;
  kind: HardwareKind;
  device: Device | null;
  /** Switch only: what is plugged in, for the port LEDs. */
  ports: State[];
}

export interface BoardModel {
  zones: Zone[];
  hardware: Hardware[];
}

export const GUESTS_KEY = "guests";
export const groupKey = (id: number): string => `g${id}`;
export const zoneKeyOf = (device: Pick<Device, "access" | "group_id">): string =>
  device.access === "guest" ? GUESTS_KEY : device.group_id === null ? "" : groupKey(device.group_id);

const MAX_HARDWARE = 6;

/** Gateway, then switches (they feed wired links), then access points (they feed Wi-Fi links): only what the network map says. */
export function hardwareOf(devices: readonly Device[], links: readonly MapLink[], gateway: string): Hardware[] {
  const byId = new Map(devices.map((d) => [d.id, d]));
  const router = devices.find((d) => deviceIp(d) === gateway) ?? null;
  const fed = (kind: MapLink["kind"]) => {
    const out = new Map<string, State[]>();
    for (const link of links) {
      const target = byId.get(link.target_id);
      if (link.kind !== kind || !target || !byId.has(link.source_id) || link.source_id === router?.id) continue;
      out.set(link.source_id, [...(out.get(link.source_id) ?? []), stateOf(target)]);
    }
    return out;
  };
  const wifi = fed("wifi");
  const wired = fed("wired");
  const item = (kind: HardwareKind, id: string, ports: State[]): Hardware => ({ key: id, kind, device: byId.get(id) ?? null, ports });
  return [
    { key: router?.id ?? "gateway", kind: "gateway" as const, device: router, ports: [] },
    ...[...wired].filter(([id]) => !wifi.has(id)).map(([id, ports]) => item("switch", id, ports)),
    ...[...wifi].map(([id, ports]) => item("ap", id, ports)),
  ].slice(0, MAX_HARDWARE);
}

export function boardModel(input: {
  devices: readonly Device[];
  groups: readonly Group[];
  guests: { name: string; look: Look; members: readonly Device[]; hours: Hours | null } | null;
  links: readonly MapLink[];
  gateway: string;
}): BoardModel {
  const known = input.devices.filter((d) => d.access !== "pending");
  const zone = (key: string, name: string, look: Look, members: Device[], hours: Hours | null, group: Group | null): Zone => ({
    key, name, look, members, hours, group,
    online: members.filter((d) => stateOf(d) === "ok").length,
    blocked: members.filter((d) => stateOf(d) === "down").length,
  });
  const zones = input.groups.map((g) => zone(groupKey(g.id), g.name, groupLook(g), known.filter((d) => d.group_id === g.id && d.access !== "guest"), g.hours ?? null, g));
  if (input.guests) zones.push(zone(GUESTS_KEY, input.guests.name, input.guests.look, [...input.guests.members], input.guests.hours, null));
  return { zones, hardware: hardwareOf(known, input.links, input.gateway) };
}
