from collections.abc import Callable
from datetime import UTC, datetime

from sqlalchemy.orm import Session

from app.access_hours import NO_GATEWAY, record_applied
from app.enforcement.reservations import (
    ReservationDiff,
    desired_reservations,
    diff_reservations,
    managed_macs,
    refused_rows,
    remember_refused,
    remember_written,
    written_macs,
)
from app.events import record_event
from app.providers.base import Policy, ProviderError, ReservationStore


def plan_sync(db: Session, store: ReservationStore, kind: str, policies: frozenset[Policy],
              now: datetime | None = None) -> ReservationDiff:
    current = store.list_reservations()
    return diff_reservations(
        desired_reservations(db, policies, now), current, managed_macs(db, kind, current), store.describe
    )


def _write(operation: Callable[[], None], label: str, mac: str | None, diff: ReservationDiff) -> bool:
    try:
        operation()
    except ProviderError as exc:
        if not exc.rejected:
            raise
        diff.refuse(label, mac, str(exc))
        return False
    return True


def apply_sync(db: Session, store: ReservationStore, kind: str, policies: frozenset[Policy],
               now: datetime | None = None) -> ReservationDiff:
    now = now or datetime.now(UTC)
    diff = plan_sync(db, store, kind, policies, now)
    before = {e.reservation.mac: e.reservation.policy in NO_GATEWAY for e in diff.to_remove if e.reservation}
    added: list[str] = []
    added_macs: set[str] = set()
    removed: list[str] = []
    changed_gateway: set[str] = set()
    try:
        for entry in diff.to_remove:
            if _write(lambda e=entry: store.remove_reservation(e), entry.display, entry.mac, diff):
                removed.append(entry.display)
        for r in diff.to_add:
            label = store.describe(r)
            if _write(lambda r=r: store.add_reservation(r), label, r.mac, diff):
                added.append(label)
                added_macs.add(r.mac)
                if before.get(r.mac, r.policy in NO_GATEWAY) != (r.policy in NO_GATEWAY):
                    changed_gateway.add(r.mac)
    finally:
        if added_macs:
            remember_written(db, kind, (written_macs(db, kind) or set()) | added_macs)
        if added or removed:
            record_event(db, "sync.applied", None, {"added": added, "removed": removed})
        # Once per refused row, until it is accepted: the hours job tries again every minute. The rows and not the
        # messages are compared, because a provider may put a timing in its answer.
        known = refused_rows(db, kind)
        if not diff.refused.keys() <= known:
            record_event(db, "sync.failed", None, {"failed": list(diff.failed)})
            remember_refused(db, kind, known | diff.refused.keys())
    remember_refused(db, kind, set(diff.refused))
    record_applied(db, policies, now, changed_gateway, {mac for mac in diff.refused.values() if mac})
    # Optional hook for provider settings that follow the reservations (e.g. Pi-hole's guest dhcp-range).
    after_sync = getattr(store, "after_sync", None)
    if after_sync is not None:
        after_sync(db)
    return diff
