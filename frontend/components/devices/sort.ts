import { deviceIp, ipSortKey } from "@/lib/format";
import { stateOf } from "@/lib/status";
import type { Device, Group } from "@/lib/types";

export type SortKey = "name" | "status" | "access" | "ip" | "mac" | "vendor" | "seen";
export type Sort = { key: SortKey; dir: "asc" | "desc" };

const text = (value: string | null | undefined) => (value ?? "").toLowerCase();
const STATE = { ok: 0, wait: 1, off: 2, down: 3 } as const;

export function sortDevices(devices: readonly Device[], sort: Sort | null): Device[] {
  const seen = (d: Device) => (d.online ? Number.MAX_SAFE_INTEGER : d.last_seen ? Date.parse(d.last_seen) : 0);
  const byIp = (a: Device, b: Device) => ipSortKey(deviceIp(a)) - ipSortKey(deviceIp(b));
  const compare: Record<SortKey, (a: Device, b: Device) => number> = {
    status: (a, b) => STATE[stateOf(a)] - STATE[stateOf(b)],
    name: (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }),
    access: (a, b) => a.access.localeCompare(b.access),
    ip: byIp,
    mac: (a, b) => text(a.mac).localeCompare(text(b.mac)),
    vendor: (a, b) => Number(!a.vendor) - Number(!b.vendor) || text(a.vendor).localeCompare(text(b.vendor)),
    seen: (a, b) => seen(b) - seen(a),
  };
  if (!sort) return [...devices];
  const sign = sort.dir === "asc" ? 1 : -1;
  return [...devices].sort((a, b) => sign * compare[sort.key](a, b) || byIp(a, b));
}

export type Section = { id: string; group: Group | null; devices: Device[] };

/** Devices by group: first the ones waiting, then those without a group, then the groups in the order of their ranges. */
export function sectionsOf(devices: readonly Device[], groups: readonly Group[]): Section[] {
  const known = new Set(groups.map((g) => g.id));
  const loose = devices.filter((d) => d.access !== "pending" && (d.group_id === null || !known.has(d.group_id)));
  return [
    { id: "pending", group: null, devices: devices.filter((d) => d.access === "pending") },
    { id: "none", group: null, devices: loose },
    ...[...groups].sort((a, b) => ipSortKey(a.range_start) - ipSortKey(b.range_start))
      .map((group) => ({ id: String(group.id), group, devices: devices.filter((d) => d.group_id === group.id && d.access !== "pending") })),
  ].filter((s) => s.devices.length > 0);
}
