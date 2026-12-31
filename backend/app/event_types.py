"""Every event type Janus records: the one list the event log filter, the notification catalogue and the frontend
read (F16). `record_event` refuses a type that is not here, and `frontend/lib/event-types.generated.ts` is generated
from it (`python -m app.event_types > ../frontend/lib/event-types.generated.ts`); tests fail when either drifts."""
import json
import sys

EVENT_TYPES: tuple[str, ...] = (
    "device.new", "device.approved", "device.blocked", "device.updated", "device.deleted", "device.offline",
    "device.ip_mismatch", "device.private_mac", "device.gateway",
    "ip.conflict",
    "infra.down", "infra.up",
    "sync.applied", "sync.failed", "sync.mode",
    "group.compacted",
    "security.new_port", "security.risky_service", "security.risk_muted", "security.risk_unmuted",
    "scan.completed", "scan.failed",
    "maintenance.start", "maintenance.end",
    "notify.test", "notify.failed",
    "import.csv",
    "settings.network", "settings.channels", "settings.providers",
    "hours.started", "hours.ended",
    "guest.added", "guest.expired", "guest.removed",
)
KNOWN = frozenset(EVENT_TYPES)


def typescript() -> str:
    body = json.dumps(list(EVENT_TYPES), indent=2)
    return ("// Generated from backend/app/event_types.py: do not edit.\n"
            "// Regenerate from backend/: python -m app.event_types > ../frontend/lib/event-types.generated.ts\n"
            f"export const EVENT_TYPES = {body} as const;\n\n"
            "export type EventType = (typeof EVENT_TYPES)[number];\n")


if __name__ == "__main__":
    sys.stdout.write(typescript())
