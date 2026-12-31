import type { Format } from "@/lib/format";
import type { T } from "@/lib/i18n";
import { isKey } from "@/lib/i18n/messages";
import type { State } from "@/lib/status";
import type { EventItem } from "@/lib/types";

// The filter list is generated from backend/app/event_types.py (one source of truth).
export { EVENT_TYPES } from "@/lib/event-types.generated";

// "pihole" and "pihole_dns" only appear in events recorded before providers became plugins.
const SERVICES: Record<string, string> = { dhcp: "DHCP", dns: "DNS", pihole: "Pi-hole", pihole_dns: "Pi-hole DNS", sentinel: "Scanner" };

type Payload = Record<string, any>;

function serviceName(p: Payload): string {
  const name = SERVICES[p.service] ?? p.service ?? "—";
  return p.provider ? `${p.provider} ${name}` : name;
}

const list = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(String) : value && typeof value === "object" ? Object.keys(value) : [];
const words = (value: unknown): string => list(value).join(", ") || "—";
// Old or partial payloads can miss a field: a dash instead of "undefined" or "null".
const dash = (value: unknown): string => (value === undefined || value === null || value === "" ? "—" : String(value));
const portOf = (p: Payload): string => `${dash(p.port)}/${dash(p.proto)}${p.service ? ` (${p.service})` : ""}`;
const party = (p: Payload): string => `${dash(p.name)} (${dash(p.mac)})`;

/** The name of an event type (events.test.ts checks that every type has one). */
export function eventTypeLabel(type: string, t: T): string {
  const key = `events.type.${type}`;
  return isKey(key) ? t(key) : type;
}

/** What happened, in one sentence. */
export function describeEvent(event: Pick<EventItem, "type" | "payload">, t: T, format?: Pick<Format, "when">): string {
  const p = (event.payload ?? {}) as Payload;
  const name = dash(p.name);
  switch (event.type) {
    case "device.new": {
      const ip = p.ip ?? t("events.text.noIp");
      return p.hostname ? t("events.text.new", { name: p.hostname, ip }) : t("events.text.newUnnamed", { ip });
    }
    case "device.approved": {
      const key = `common.access.${p.access}`;
      return t("events.text.approved", { name, ip: dash(p.ip), access: isKey(key) ? t(key) : dash(p.access) });
    }
    case "device.blocked":
      return t("events.text.blocked", { name });
    case "device.deleted":
      return t("events.text.deleted", { name: p.ip ? `${name} (${p.ip})` : name });
    case "device.updated":
      return t("events.text.updated", { what: list(p.changes).join(", ") || t("events.text.aDevice") });
    case "device.offline":
      return t("events.text.offline", { name, hours: dash(p.hours) });
    case "device.ip_mismatch":
      return t("events.text.mismatch", { name, ip: dash(p.ip), expected: dash(p.expected) });
    case "device.private_mac":
      return t("events.text.privateMac", { name: dash(p.previous_name) });
    case "device.gateway":
      return t("events.text.gateway");
    case "ip.conflict":
      return p.claimant && p.owner
        ? t(p.reserved ? "events.text.conflictAssigned" : "events.text.conflictUsed", { claimant: party(p.claimant), ip: dash(p.ip), owner: party(p.owner) })
        : t("events.text.conflict", { ip: dash(p.ip) });
    case "infra.down":
      return t("events.text.down", { name: serviceName(p) });
    case "infra.up":
      return t("events.text.up", { name: serviceName(p) });
    case "sync.applied":
      return t("events.text.synced", { added: list(p.added).length, removed: list(p.removed).length });
    case "sync.failed":
      return t("events.text.refused", { n: list(p.failed).length });
    case "security.new_port":
      return t("events.text.newPort", { port: `${dash(p.port)}/${dash(p.proto)}` });
    case "security.risky_service": {
      const ports: { port: number }[] = p.ports ?? (p.port ? [{ port: p.port }] : []);
      return t("events.text.risky", { n: Math.max(1, ports.length), ports: ports.map((x) => x.port).join(", ") || "—" });
    }
    case "security.risk_muted":
      return t("events.text.muted", { port: portOf(p) });
    case "security.risk_unmuted":
      return t("events.text.unmuted", { port: portOf(p) });
    case "scan.completed":
      return t("events.text.scanned", { n: Number(p.open_ports ?? 0) });
    case "scan.failed":
      return t("events.text.scanFailed", { error: dash(p.error) });
    case "maintenance.start":
      return t("events.text.maintenanceStart");
    case "maintenance.end":
      return t("events.text.maintenanceEnd");
    case "notify.test":
      return t("events.text.test", { channel: dash(p.channel) });
    case "notify.failed":
      return t("events.text.notifyFailed");
    case "guest.added":
      return t("events.text.guestAdded", { name });
    case "guest.expired":
      return t("events.text.guestExpired", { name });
    case "guest.removed":
      return t("events.text.guestRemoved", { name });
    case "hours.started":
    case "hours.ended": {
      const group = p.guests ? t("common.guests") : dash(p.group);
      const on = event.type === "hours.started";
      return p.until && format
        ? t(on ? "events.text.hoursOnUntil" : "events.text.hoursOffUntil", { group, until: format.when(p.until, Date.parse((event as EventItem).ts) || undefined) })
        : t(on ? "events.text.hoursOn" : "events.text.hoursOff", { group });
    }
    case "sync.mode":
      return `${t("events.text.mode", { mode: dash(p.to) })}${p.actor ? ` (${p.actor})` : ""}`;
    case "group.compacted":
      return t("events.text.compacted", { group: dash(p.group), n: list(p.moves).length });
    case "settings.network":
      return t("events.text.network", { what: words(p.changes) });
    case "settings.channels":
      return t("events.text.channels", { what: words(p.changed) });
    case "settings.providers":
      return t("events.text.provider", { role: p.role ? String(p.role).toUpperCase() : "—", before: p.kind_before ?? "—", after: p.kind_after ?? "—" });
    case "import.csv":
      return t("events.text.csv", { created: Number(p.devices_created ?? 0), updated: Number(p.devices_updated ?? 0) });
    default:
      return event.type;
  }
}

const DOWN = new Set(["ip.conflict", "infra.down", "security.risky_service", "sync.failed", "scan.failed", "notify.failed", "device.blocked"]);
const WAIT = new Set(["device.new", "device.ip_mismatch", "device.private_mac", "security.new_port", "maintenance.start"]);
const OK = new Set(["device.approved", "infra.up", "sync.applied", "scan.completed", "notify.test", "maintenance.end", "guest.added", "hours.started"]);

/** Colour of the event's square. */
export function eventState(type: string): State {
  return DOWN.has(type) ? "down" : WAIT.has(type) ? "wait" : OK.has(type) ? "ok" : "off";
}
