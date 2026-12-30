// Generated from backend/app/event_types.py: do not edit.
// Regenerate from backend/: python -m app.event_types > ../frontend/lib/event-types.generated.ts
export const EVENT_TYPES = [
  "device.new",
  "device.approved",
  "device.blocked",
  "device.updated",
  "device.deleted",
  "device.offline",
  "device.ip_mismatch",
  "device.private_mac",
  "device.gateway",
  "ip.conflict",
  "infra.down",
  "infra.up",
  "sync.applied",
  "sync.failed",
  "sync.mode",
  "group.compacted",
  "security.new_port",
  "security.risky_service",
  "security.risk_muted",
  "security.risk_unmuted",
  "scan.completed",
  "scan.failed",
  "maintenance.start",
  "maintenance.end",
  "notify.test",
  "notify.failed",
  "import.csv",
  "settings.network",
  "settings.channels",
  "settings.providers",
  "guest.added",
  "guest.expired",
  "guest.removed"
] as const;

export type EventType = (typeof EVENT_TYPES)[number];
