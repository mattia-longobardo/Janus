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

export function lastOctet(ip: string): number {
  return Number(ip.split(".")[3]);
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

export interface Cell {
  addr: number;
  ip: string;
  /** Last octet, the short label of the cell. */
  octet: number;
  group: Group | null;
  device: Device | null;
  /** Network, broadcast or gateway: never assignable. */
  reserved: boolean;
}

function inRange(addr: number, start: string, end: string): boolean {
  return ipToInt(start) <= addr && addr <= ipToInt(end);
}

/**
 * The cells of one block of the plan. Without a block the plan covers the /24 that contains the gateway.
 * Network and broadcast are those of the subnet, not of each /24: inside a /23 the .255 of the first block is a
 * normal address.
 */
export function buildCells(groups: Group[], devices: Device[], gatewayIp: string, subnetCidr?: string, block?: Block): Cell[] {
  const subnet = parseSubnet(subnetCidr ?? null, gatewayIp);
  const range = block ?? blocks(subnet).find((b) => b.start <= ipToInt(gatewayIp) && ipToInt(gatewayIp) <= b.end) ?? blocks(subnet)[0];
  const byAddr = new Map<number, Device>();
  for (const device of devices) {
    if (device.static_ip) byAddr.set(ipToInt(device.static_ip), device);
  }
  const gateway = ipToInt(gatewayIp);
  const cells: Cell[] = [];
  for (let addr = range.start; addr <= range.end; addr++) {
    cells.push({
      addr,
      ip: intToIp(addr),
      octet: addr % 256,
      group: groups.find((g) => inRange(addr, g.range_start, g.range_end)) ?? null,
      device: byAddr.get(addr) ?? null,
      reserved: (subnet.size > 2 && (addr === subnet.network || addr === subnet.broadcast)) || addr === gateway,
    });
  }
  return cells;
}

export function rangeUsage(group: Group, devices: Device[]): { used: number; total: number } {
  const start = ipToInt(group.range_start);
  const end = ipToInt(group.range_end);
  const used = devices.filter((d) => d.static_ip && ipToInt(d.static_ip) >= start && ipToInt(d.static_ip) <= end).length;
  return { used, total: end - start + 1 };
}

/** Short label of a range: ".10–.19" inside one /24, full addresses across blocks. */
export function rangeLabel(start: string, end: string): string {
  const a = ipToInt(start);
  const b = ipToInt(end);
  if (Math.floor(a / 256) === Math.floor(b / 256)) return `.${a % 256}–.${b % 256}`;
  return `${start}–${end}`;
}

export type Pool = { start: string; end: string };

// The guest pool is optional: an empty start or end means there is none.
export function guestPool(network: { guest_start: string; guest_end: string }): Pool | null {
  return network.guest_start && network.guest_end ? { start: network.guest_start, end: network.guest_end } : null;
}

/** Whether an address (integer, or dotted string) is inside a pool; a missing pool is empty. */
export function inPool(addr: number | string, pool: Pool | null): boolean {
  if (pool === null) return false;
  const value = typeof addr === "string" ? ipToInt(addr) : addr;
  return inRange(value, pool.start, pool.end);
}

// Guests have no reservation: what counts is the address they currently lease.
export function poolUsage(pool: Pool, guests: Device[]): { used: number; total: number } {
  const used = guests.filter((g) => g.last_ip && inPool(g.last_ip, pool)).length;
  return { used, total: ipToInt(pool.end) - ipToInt(pool.start) + 1 };
}
