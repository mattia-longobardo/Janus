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

export function describeEvent(event: Pick<EventItem, "type" | "payload">): string {
  const p = event.payload as Record<string, any>;
  switch (event.type) {
    case "device.new":
      return `New device ${p.hostname ? `${p.hostname} ` : ""}on ${p.ip ?? "no IP yet"}`;
    case "device.approved":
      return `Approved ${p.name} → ${p.ip} (${ACCESS_LABELS[p.access as Access] ?? p.access})`;
    case "device.blocked":
      return `Blocked ${p.name}`;
    case "device.deleted":
      return `Deleted ${p.name}${p.ip ? ` (${p.ip})` : ""}`;
    case "device.updated":
      return `Updated ${Object.keys(p.changes ?? {}).join(", ") || "device"}`;
    case "device.offline":
      return `${p.name} offline for more than ${p.hours} h`;
    case "device.ip_mismatch":
      return `${p.name} uses ${p.ip}, reserved ${p.expected}`;
    case "device.private_mac":
      return `Private MAC looks like ${p.previous_name}`;
    case "device.gateway":
      return "Gateway registered";
    case "ip.conflict":
      if (p.claimant && p.owner) {
        return `${p.claimant.name} (${p.claimant.mac}) tried to take ${p.ip}, ${p.reserved ? "assigned to" : "used by"} ${p.owner.name} (${p.owner.mac})`;
      }
      return `IP conflict on ${p.ip}`;
    case "infra.down":
      return `${serviceName(p)} unreachable`;
    case "infra.up":
      return `${serviceName(p)} reachable again`;
    case "sync.applied":
      return `DHCP reservations: +${(p.added ?? []).length} −${(p.removed ?? []).length}`;
    case "sync.failed":
      return `The DHCP provider refused ${(p.failed ?? []).length} reservation(s)`;
    case "security.new_port":
      return `New open port ${p.port}/${p.proto}`;
    case "security.risky_service": {
      const ports: { port: number }[] = p.ports ?? (p.port ? [{ port: p.port }] : []);
      return ports.length > 1
        ? `Risky services on ports ${ports.map((x) => x.port).join(", ")}`
        : `Risky service on port ${ports[0]?.port ?? "?"}`;
    }
    case "security.risk_muted":
      return `Muted alerts for port ${p.port}/${p.proto}${p.service ? ` (${p.service})` : ""}`;
    case "security.risk_unmuted":
      return `Alerts back on for port ${p.port}/${p.proto}${p.service ? ` (${p.service})` : ""}`;
    case "scan.completed":
      return `Scan finished: ${p.open_ports} open port(s)`;
    case "scan.failed":
      return `Scan failed: ${p.error}`;
    case "maintenance.start":
      return "Maintenance window started";
    case "maintenance.end":
      return "Maintenance window ended";
    case "notify.test":
      return `Test notification (${p.channel})`;
    case "notify.failed":
      return "Notification could not be delivered";
    case "guest.added":
      return `Guest ${p.name} added`;
    case "guest.expired":
      return `Guest ${p.name} expired`;
    case "guest.removed":
      return `Guest ${p.name} removed`;
    case "sync.mode":
      return `Enforcement switched to ${p.to}${p.actor ? ` (${p.actor})` : ""}`;
    case "group.compacted":
      return `Closed the gaps of ${p.group}: ${(p.moves ?? []).length} device(s) moved`;
    case "settings.network":
      return `Network settings changed: ${Object.keys(p.changes ?? {}).join(", ") || "—"}`;
    case "settings.channels":
      return `Notification channels changed: ${(p.changed ?? []).join(", ") || "—"}`;
    case "settings.providers":
      return `${(p.role ?? "").toUpperCase() || "Provider"} provider: ${p.kind_before ?? "none"} → ${p.kind_after ?? "none"}`;
    case "import.csv":
      return `CSV import: ${p.devices_created ?? 0} created, ${p.devices_updated ?? 0} updated`;
    default:
      return event.type;
  }
}
