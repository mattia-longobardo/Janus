import type { Device, Group } from "@/lib/types";

// IPv4 addresses as unsigned 32-bit integers. The backend accepts subnets from /16 to /30 (F20); the plan works on
// the whole subnet and the page shows it one /24 block at a time.

export function ipToInt(ip: string): number {
  const parts = ip.trim().split(".");
  if (parts.length !== 4) return NaN;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part) || Number(part) > 255) return NaN;
    value = value * 256 + Number(part);
  }
  return value;
}

export function intToIp(value: number): string {
  return [24, 16, 8, 0].map((shift) => Math.floor(value / 2 ** shift) % 256).join(".");
}

export type Subnet = { network: number; broadcast: number; prefix: number; size: number };

/** Parses "a.b.c.d/n". An invalid or missing value falls back to the /24 that contains `fallbackIp`. */
export function parseSubnet(cidr: string | null | undefined, fallbackIp = "192.168.1.1"): Subnet {
  const [ip, bits] = (cidr ?? "").split("/");
  const prefix = Number(bits);
  const base = ipToInt(ip ?? "");
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32 || Number.isNaN(base)) {
    const fb = ipToInt(fallbackIp);
    const network = Math.floor((Number.isNaN(fb) ? ipToInt("192.168.1.1") : fb) / 256) * 256;
    return { network, broadcast: network + 255, prefix: 24, size: 256 };
  }
  const size = 2 ** (32 - prefix);
  const network = Math.floor(base / size) * size;
  return { network, broadcast: network + size - 1, prefix, size };
}

export type Block = { start: number; end: number; label: string };

/** The /24 blocks of a subnet (one block for a /24 or smaller). */
export function blocks(subnet: Subnet): Block[] {
  const step = Math.min(256, subnet.size);
  const out: Block[] = [];
  for (let start = subnet.network; start <= subnet.broadcast; start += step) {
    const end = start + step - 1;
    out.push({ start, end, label: `${intToIp(start)}/${step === 256 ? 24 : subnet.prefix}` });
  }
  return out;
}

/** A named interval of the plan: a group, the guest pool or the quarantine pool. */
export interface Range {
  id: string;
  kind: "group" | "guests" | "quarantine";
  start: number;
  end: number;
  group?: Group;
}

export function planRanges(groups: readonly Group[], pool: Pool | null, quarantine: Pool | null): Range[] {
  const of = (id: string, kind: Range["kind"], start: string, end: string, group?: Group): Range => ({ id, kind, start: ipToInt(start), end: ipToInt(end), group });
  return [
    ...groups.map((g) => of(String(g.id), "group", g.range_start, g.range_end, g)).sort((a, b) => a.start - b.start),
    ...(pool ? [of("guests", "guests", pool.start, pool.end)] : []),
    ...(quarantine ? [of("quarantine", "quarantine", quarantine.start, quarantine.end)] : []),
  ];
}

export type Zone = "net" | "bcast" | "gateway" | "range" | "infra" | "none";

export interface Cell {
  addr: number;
  ip: string;
  /** Last octet, the short label of the cell. */
  octet: number;
  /** "infra": a device without a group, outside every range; "none": no range, so Janus never assigns it. */
  zone: Zone;
  range: Range | null;
  device: Device | null;
  reserved: boolean;
}

/** One address. Network and broadcast are those of the subnet: inside a /23 the .255 of the first block is a normal address. */
export function cellAt(addr: number, subnet: Subnet, gateway: number, ranges: readonly Range[], taken: Occupancy): Cell {
  const held = taken.get(addr);
  const range = ranges.find((r) => r.start <= addr && addr <= r.end) ?? null;
  const zone: Zone = subnet.size > 2 && addr === subnet.network ? "net" : subnet.size > 2 && addr === subnet.broadcast ? "bcast"
    : addr === gateway ? "gateway" : range ? "range" : held && held.device.group_id === null && !["guest", "pending"].includes(held.device.access) ? "infra" : "none";
  return { addr, ip: intToIp(addr), octet: addr % 256, zone, range, device: held?.device ?? null, reserved: held?.reserved ?? false };
}

/** What "Find" means: a full address of the subnet, or the last octet when there is one block. */
export function findAddress(text: string, subnet: Subnet): number | null {
  const value = text.trim();
  const addr = /^\d{1,3}$/.test(value) && subnet.size <= 256 ? Math.floor(subnet.network / 256) * 256 + Number(value) : ipToInt(value);
  return addr >= subnet.network && addr <= subnet.broadcast ? addr : null;
}

const COLUMNS = 16;

/** The address a key moves to inside a block, or null when the grid does not handle it. Rows start at multiples of 16. */
export function nextAddress(key: string, ctrl: boolean, at: number, block: Block): number | null {
  const col = (at - block.start) % COLUMNS;
  const moves: Record<string, number> = {
    ArrowRight: at + 1, ArrowLeft: at - 1, ArrowDown: at + COLUMNS, ArrowUp: at - COLUMNS, PageDown: at + COLUMNS * 4, PageUp: at - COLUMNS * 4,
    Home: ctrl ? block.start : at - col, End: ctrl ? block.end : Math.min(block.end, at - col + COLUMNS - 1),
  };
  if (!Object.hasOwn(moves, key)) return null;
  return moves[key] >= block.start && moves[key] <= block.end ? moves[key] : at;
}

/** Who holds each address: reservations first, then online devices on an address DHCP gave them. */
export type Occupancy = ReadonlyMap<number, { device: Device; reserved: boolean }>;

export function occupancy(devices: readonly Device[]): Occupancy {
  const found = new Map<number, { device: Device; reserved: boolean }>();
  for (const device of devices) if (device.static_ip) found.set(ipToInt(device.static_ip), { device, reserved: true });
  for (const device of devices) {
    const leased = device.last_ip ? ipToInt(device.last_ip) : NaN;
    if (device.online && leased && !found.has(leased)) found.set(leased, { device, reserved: false });
  }
  return found;
}

export function rangeUsage(start: string, end: string, taken: Occupancy): { used: number; total: number } {
  const [a, b] = [ipToInt(start), ipToInt(end)];
  let used = 0;
  for (const addr of taken.keys()) if (a <= addr && addr <= b) used++;
  return { used, total: b - a + 1 };
}

/** Short label of a range: ".10–.19" inside one /24, full addresses across blocks. */
export function rangeLabel(start: string, end: string): string {
  const a = ipToInt(start);
  const b = ipToInt(end);
  if (a === b) return `.${a % 256}`;
  if (Math.floor(a / 256) === Math.floor(b / 256)) return `.${a % 256}–.${b % 256}`;
  return `${start}–${end}`;
}

export type Pool = { start: string; end: string };

// The guest pool is optional: an empty start or end means there is none.
export function guestPool(network: { guest_start: string; guest_end: string }): Pool | null {
  return network.guest_start && network.guest_end ? { start: network.guest_start, end: network.guest_end } : null;
}
