import type { Key } from "@/lib/i18n";
import type { EventType } from "@/lib/event-types.generated";

/** The kinds of the log filter, each with its event types (event-families.test.ts checks that no type is left out). */
export const EVENT_FAMILIES = [
  { id: "new", label: "events.family.new", types: ["device.new"] },
  { id: "access", label: "events.family.access", types: ["device.approved", "device.blocked", "guest.added", "guest.expired", "guest.removed"] },
  { id: "devices", label: "events.family.devices", types: ["device.offline", "device.updated", "device.deleted", "device.private_mac", "device.gateway"] },
  { id: "ip", label: "events.family.ip", types: ["ip.conflict", "device.ip_mismatch", "group.compacted"] },
  { id: "hours", label: "events.family.hours", types: ["hours.started", "hours.ended"] },
  { id: "security", label: "events.family.security", types: ["security.new_port", "security.risky_service", "security.risk_muted", "security.risk_unmuted", "scan.completed", "scan.failed"] },
  { id: "services", label: "events.family.services", types: ["infra.down", "infra.up", "sync.applied", "sync.failed", "sync.mode", "maintenance.start", "maintenance.end", "notify.test", "notify.failed"] },
  { id: "changes", label: "events.family.changes", types: ["settings.network", "settings.channels", "settings.providers", "import.csv"] },
] as const satisfies readonly { id: string; label: Key; types: readonly EventType[] }[];

type Family = (typeof EVENT_FAMILIES)[number];
const has = (family: Family, type: string) => (family.types as readonly string[]).includes(type);

export function familyOf(type: string): Family | undefined {
  return EVENT_FAMILIES.find((f) => has(f, type));
}

/** `kind`: "" for all, a family or one exact type. */
export function inKind(type: string, kind: string): boolean {
  if (!kind || type === kind) return true;
  const family = EVENT_FAMILIES.find((f) => f.id === kind);
  return Boolean(family && has(family, type));
}
