import { ipSortKey } from "@/lib/format";
import type { T } from "@/lib/i18n";

export interface UnifiClient {
  mac: string;
  name: string;
  ip: string | null;
  online: boolean;
  uplink: string | null;
  ssid: string | null;
  signal: number | null;
  uptime_s: number | null;
  device_id: string | null;
}

export type Connection = "all" | "wired" | "wifi";

/** By Wi-Fi: it has a network name, or hangs from an access point ("AP …" in the backend). */
const isWifi = (c: UnifiClient) => Boolean(c.ssid) || Boolean(c.uplink?.startsWith("AP "));

/** Online first, then by address. An offline client has no connection to filter by. */
export function filterClients(clients: readonly UnifiClient[], query: string, connection: Connection): UnifiClient[] {
  const q = query.trim().toLowerCase();
  return clients
    .filter((c) => connection === "all" || (connection === "wifi" ? isWifi(c) : c.uplink && !isWifi(c)))
    .filter((c) => !q || [c.name, c.ip, c.mac, c.uplink, c.ssid].some((v) => v?.toLowerCase().includes(q)))
    .sort((a, b) => Number(b.online) - Number(a.online) || ipSortKey(a.ip) - ipSortKey(b.ip) || a.mac.localeCompare(b.mac));
}

/** A word next to the dBm, so the number is not needed to understand it. */
export function signalLevel(dbm: number): { key: "good" | "fair" | "weak"; bars: number } {
  return dbm >= -60 ? { key: "good", bars: 3 } : dbm >= -72 ? { key: "fair", bars: 2 } : { key: "weak", bars: 1 };
}

export function uptimeText(seconds: number | null, t: T): string {
  if (seconds === null) return "—";
  if (seconds < 3600) return t("network.clients.minutes", { n: Math.floor(seconds / 60) });
  if (seconds < 86_400) return t("network.clients.hours", { n: Math.floor(seconds / 3600) });
  return t("network.clients.days", { n: Math.floor(seconds / 86_400) });
}

/** The backend writes a cable as "Switch Office port 4" (providers/unifi/provider.py). */
const PORT = /^(.*) port (\d+)$/;

/** The access point or switch, without the port. */
export function uplinkDevice(uplink: string): string {
  return PORT.exec(uplink)?.[1] ?? uplink;
}

export function uplinkText(uplink: string | null, t: T): string {
  const match = uplink ? PORT.exec(uplink) : null;
  return match ? t("network.clients.port", { uplink: match[1], port: match[2] }) : uplink || "—";
}
