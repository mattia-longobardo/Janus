import { ACCESS_LABELS } from "@/lib/format";
import type { Access, EventItem } from "@/lib/types";

// The filter list is generated from backend/app/event_types.py (one source of truth, F16).
export { EVENT_TYPES } from "@/lib/event-types.generated";

// "pihole" and "pihole_dns" only appear in events recorded before providers became plugins.
const SERVICES: Record<string, string> = { dhcp: "DHCP", dns: "DNS", pihole: "Pi-hole", pihole_dns: "Pi-hole DNS", sentinel: "Scanner" };

function serviceName(p: Record<string, any>): string {
  const name = SERVICES[p.service] ?? p.service;
  return p.provider ? `${p.provider} ${name}` : name;
}

// Old or partial payloads can miss a field: show a dash instead of "undefined" or "null".
function s(strings: TemplateStringsArray, ...values: unknown[]): string {
  return strings.reduce((out, part, i) => out + part + (i < values.length ? (values[i] ?? "—") : ""), "");
}

const list = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(String) : value && typeof value === "object" ? Object.keys(value) : [];

export function describeEvent(event: Pick<EventItem, "type" | "payload">): string {
  const p = (event.payload ?? {}) as Record<string, any>;
  switch (event.type) {
    case "device.new":
      return s`New device ${p.hostname ? `${p.hostname} ` : ""}on ${p.ip ?? "no IP yet"}`;
    case "device.approved":
      return s`Approved ${p.name} → ${p.ip} (${ACCESS_LABELS[p.access as Access] ?? p.access})`;
    case "device.blocked":
      return s`Blocked ${p.name}`;
    case "device.deleted":
      return s`Deleted ${p.name}${p.ip ? ` (${p.ip})` : ""}`;
    case "device.updated":
      return s`Updated ${list(p.changes).join(", ") || "device"}`;
    case "device.offline":
      return s`${p.name} offline for more than ${p.hours} h`;
    case "device.ip_mismatch":
      return s`${p.name} uses ${p.ip}, reserved ${p.expected}`;
    case "device.private_mac":
      return s`Private MAC looks like ${p.previous_name}`;
    case "device.gateway":
      return "Gateway registered";
    case "ip.conflict":
      if (p.claimant && p.owner) {
        return s`${p.claimant.name} (${p.claimant.mac}) tried to take ${p.ip}, ${p.reserved ? "assigned to" : "used by"} ${p.owner.name} (${p.owner.mac})`;
      }
      return s`IP conflict on ${p.ip}`;
    case "infra.down":
      return s`${serviceName(p)} unreachable`;
    case "infra.up":
      return s`${serviceName(p)} reachable again`;
    case "sync.applied":
      return s`DHCP reservations: +${list(p.added).length} −${list(p.removed).length}`;
    case "sync.failed":
      return s`The DHCP provider refused ${list(p.failed).length} reservation(s)`;
    case "security.new_port":
      return s`New open port ${p.port}/${p.proto}`;
    case "security.risky_service": {
      const ports: { port: number }[] = p.ports ?? (p.port ? [{ port: p.port }] : []);
      return ports.length > 1
        ? s`Risky services on ports ${ports.map((x) => x.port).join(", ")}`
        : s`Risky service on port ${ports[0]?.port ?? "?"}`;
    }
    case "security.risk_muted":
      return s`Muted alerts for port ${p.port}/${p.proto}${p.service ? ` (${p.service})` : ""}`;
    case "security.risk_unmuted":
      return s`Alerts back on for port ${p.port}/${p.proto}${p.service ? ` (${p.service})` : ""}`;
    case "scan.completed":
      return s`Scan finished: ${p.open_ports} open port(s)`;
    case "scan.failed":
      return s`Scan failed: ${p.error}`;
    case "maintenance.start":
      return "Maintenance window started";
    case "maintenance.end":
      return "Maintenance window ended";
    case "notify.test":
      return s`Test notification (${p.channel})`;
    case "notify.failed":
      return "Notification could not be delivered";
    case "guest.added":
      return s`Guest ${p.name} added`;
    case "guest.expired":
      return s`Guest ${p.name} expired`;
    case "guest.removed":
      return s`Guest ${p.name} removed`;
    case "sync.mode":
      return s`Enforcement switched to ${p.to}${p.actor ? ` (${p.actor})` : ""}`;
    case "group.compacted":
      return s`Closed the gaps of ${p.group}: ${list(p.moves).length} device(s) moved`;
    case "settings.network":
      return s`Network settings changed: ${list(p.changes).join(", ") || "—"}`;
    case "settings.channels":
      return s`Notification channels changed: ${list(p.changed).join(", ") || "—"}`;
    case "settings.providers":
      return s`${(p.role ?? "").toUpperCase() || "Provider"} provider: ${p.kind_before ?? "none"} → ${p.kind_after ?? "none"}`;
    case "import.csv":
      return s`CSV import: ${p.devices_created ?? 0} created, ${p.devices_updated ?? 0} updated`;
    default:
      return event.type;
  }
}
