import type { T } from "@/lib/i18n";
import type { Device, ServiceItem } from "@/lib/types";

export type RiskLevel = "high" | "medium" | "low" | "none";
export type Tip = { text: string; bad?: boolean };

/** Muted ports are risks somebody accepted: they do not count. */
export const isRisky = (s: ServiceItem) => s.risk !== "none" && !s.muted;

export function riskLevel(services: readonly ServiceItem[]): RiskLevel {
  const active = services.filter(isRisky);
  if (active.some((s) => s.risk === "high")) return "high";
  if (active.length) return "medium";
  return services.length ? "low" : "none";
}

const RISK_ORDER = { high: 0, warning: 1, none: 2 } as const;

export function sortServices(services: readonly ServiceItem[]): ServiceItem[] {
  return [...services].sort((a, b) => RISK_ORDER[a.risk] - RISK_ORDER[b.risk] || a.port - b.port);
}

function adviceFor(s: ServiceItem, t: T): string {
  const name = (s.service ?? "").toLowerCase();
  const port = `${s.port}/${s.proto}`;
  if (name === "telnet" || s.port === 23 || s.port === 2323) return t("devices.advice.telnet", { port });
  if (name === "ftp" || s.port === 21) return t("devices.advice.ftp", { port });
  if (name === "upnp") return t("devices.advice.upnp", { port });
  if (name === "vnc" || s.port === 5900 || s.port === 5901) return t("devices.advice.vnc", { port });
  if (name === "ms-wbt-server" || s.port === 3389) return t("devices.advice.rdp", { port });
  return t(s.risk === "high" ? "devices.advice.close" : "devices.advice.check", { port, service: s.service ?? t("devices.advice.thisService") });
}

/** What the user can do about a device, the risky ports first. */
export function adviceList(device: Pick<Device, "access" | "last_ip" | "last_scan_at" | "private_mac">, services: readonly ServiceItem[], scanWindow: { start: string; end: string }, t: T): Tip[] {
  const risky = sortServices(services).filter(isRisky);
  const muted = services.filter((s) => s.risk !== "none" && s.muted).length;
  const tips: Tip[] = risky.map((s) => ({ text: adviceFor(s, t), bad: s.risk === "high" }));
  if (muted) tips.push({ text: t("devices.advice.muted", { n: muted }) });
  if (!device.last_scan_at) {
    // Nothing to scan without an address, and a blocked device does not answer.
    if (device.last_ip && device.access !== "blocked") tips.push({ text: t("devices.advice.scan", scanWindow) });
  } else if (!risky.length) tips.push({ text: t(services.length ? "devices.advice.safe" : "devices.advice.noPorts") });
  if (device.access === "lan_only") tips.push({ text: t("devices.advice.lanOnly") });
  if (device.private_mac) tips.push({ text: t("devices.advice.privateMac") });
  return tips;
}
