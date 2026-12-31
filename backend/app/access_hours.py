"""Access hours applied to devices: which reservations are LAN only now, what was written, what the UI shows.

Precedence: blocked, pending and LAN-only devices are never touched by the hours. Outside the hours an `authorized`
device (or a guest) gets the provider's LAN-only policy; the access saved in Janus does not change. A provider without
that policy keeps the Internet on and the state says `unsupported`: a block would take the LAN away too (F6).
"""
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from typing import Any, Literal
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app import guests, schedules
from app.events import record_event
from app.general import current_tz
from app.models import Access, Device, Group, Setting
from app.providers.base import Lease, Policy

# Scopes with a suspension on the DHCP provider. `refused`: MACs whose row the provider did not take in the last sync;
# `open`: the hours started again and only those are missing. The scope is settled when `refused` is empty.
APPLIED_KEY = "hours.applied"
WAITING_KEY = "hours.waiting"   # MACs whose gateway policy changed and whose lease is older than the change
GUESTS_SCOPE = "guests"
CLOCK_SLACK = timedelta(seconds=5)
HoursKind = Literal["on", "out", "applying", "unsupported", "dry_run"]

# The policy that keeps the LAN and drops the Internet, for each policy the hours can suspend.
SUSPENDED: dict[Policy, Policy] = {Policy.FULL: Policy.LAN_ONLY, Policy.GUEST: Policy.GUEST_LAN_ONLY}
NO_GATEWAY = frozenset(SUSPENDED.values())


def group_scope(group_id: int) -> str:
    return f"group:{group_id}"


def scope_of(device: Device) -> str | None:
    """The scope whose hours the device follows, if that scope has any."""
    if device.access is Access.guest:
        return GUESTS_SCOPE
    if device.access is Access.authorized and device.group_id is not None:
        return group_scope(device.group_id)
    return None


@dataclass(frozen=True)
class Scope:
    key: str
    name: str | None      # None: the guests, whose name the UI translates
    schedule: schedules.Schedule
    policy: Policy        # what its devices have inside the hours


def scopes(db: Session) -> dict[str, Scope]:
    """Every group with access hours, plus the guests when they have some."""
    found = [Scope(group_scope(g.id), g.name, g.access_hours, Policy.FULL)
             for g in db.scalars(select(Group).where(Group.access_hours.is_not(None))) if g.access_hours]
    guest_hours = guests.SETTINGS.load(db)["access_hours"]
    if guest_hours:
        found.append(Scope(GUESTS_SCOPE, None, guest_hours, Policy.GUEST))
    return {s.key: s for s in found}


def suspended_scopes(db: Session, policies: frozenset[Policy], now: datetime,
                     known: dict[str, Scope] | None = None) -> set[str]:
    """Scopes out of hours now that the provider can suspend."""
    tz = current_tz(db)
    return {s.key for s in (scopes(db) if known is None else known).values()
            if SUSPENDED[s.policy] in policies and not schedules.state(s.schedule, now, tz)[0]}


def _stored(db: Session, key: str) -> dict[str, Any]:
    row = db.get(Setting, key)
    return dict(row.value) if row is not None and isinstance(row.value, dict) else {}


def _store(db: Session, key: str, value: dict[str, Any]) -> None:
    db.merge(Setting(key=key, value=value))
    db.flush()


def change_due(db: Session, policies: frozenset[Policy], now: datetime) -> bool:
    applied = _stored(db, APPLIED_KEY)
    return suspended_scopes(db, policies, now) != set(applied) or any(entry.get("refused") for entry in applied.values())


def record_applied(db: Session, policies: frozenset[Policy], now: datetime, changed_macs: Iterable[str],
                   refused_macs: set[str]) -> None:
    """After a sync: one event per scope whose hours started or ended, the scopes with a row the provider refused (the
    job tries them again), and the MACs that still hold the old lease."""
    known, applied = scopes(db), _stored(db, APPLIED_KEY)
    suspended, tz = suspended_scopes(db, policies, now, known), current_tz(db)
    for key in sorted(suspended ^ {key for key, entry in applied.items() if not entry.get("open")}):
        scope = known.get(key)
        name = scope.name if scope is not None else applied[key].get("name")
        until = schedules.state(scope.schedule, now, tz)[1] if scope is not None else None
        record_event(db, "hours.ended" if key in suspended else "hours.started", None, {
            "group": name, "guests": key == GUESTS_SCOPE, "until": until.isoformat() if until else None})
    refused: dict[str, list[str]] = {}
    if refused_macs:
        for device in db.scalars(select(Device).where(Device.mac.in_(refused_macs)).order_by(Device.mac)):
            refused.setdefault(scope_of(device) or "", []).append(device.mac)
    wanted: dict[str, Any] = {}
    for key in sorted(suspended | (applied.keys() & refused.keys())):
        entry = applied.get(key) or {"since": now.isoformat(), "name": known[key].name}
        wanted[key] = {**entry, "refused": refused.get(key, []), "open": key not in suspended}
    if wanted != applied:
        _store(db, APPLIED_KEY, wanted)
    # A row accepted at a later try: its old one was removed by an earlier sync, but the device still holds that lease.
    accepted = {mac for entry in applied.values() for mac in entry.get("refused", [])} - refused_macs
    changed = {mac: {"since": now.isoformat(), "until": None} for mac in accepted.union(changed_macs)}
    if changed:
        _store(db, WAITING_KEY, _stored(db, WAITING_KEY) | changed)


def forget_written(db: Session) -> None:
    """Another box holds DHCP: what was written on the old one says nothing about the new one."""
    for key in (APPLIED_KEY, WAITING_KEY):
        if _stored(db, key):
            _store(db, key, {})


def waiting(db: Session) -> dict[str, Any]:
    return _stored(db, WAITING_KEY)


def refresh_waiting(db: Session, leases: list[Lease], lease_s: int | None, now: datetime) -> None:
    """Forget the devices that renewed after the change (or hold no lease) and estimate when the others will: a
    client renews halfway through its lease and, at worst, asks again when it expires."""
    by_mac = {lease.mac: lease for lease in leases}
    kept: dict[str, Any] = {}
    for mac, entry in waiting(db).items():
        lease = by_mac.get(mac)
        if lease is None or (lease.expires is not None and lease.expires <= now):
            continue
        until = lease.expires
        if lease.expires is not None and lease_s is not None:
            granted = lease.expires - timedelta(seconds=lease_s)
            if datetime.fromisoformat(entry["since"]) <= granted + CLOCK_SLACK and granted <= now + CLOCK_SLACK:
                continue
            halfway = lease.expires - timedelta(seconds=lease_s / 2)
            until = halfway if halfway > now else lease.expires
        kept[mac] = {**entry, "until": until.isoformat() if until else None}
    _store(db, WAITING_KEY, kept)


@dataclass
class HoursView:
    """Answers "what do the hours do to this device or group now" for one request, loading everything once."""
    db: Session
    now: datetime
    policies: frozenset[Policy]
    apply: bool
    tz: ZoneInfo = field(init=False)

    def __post_init__(self) -> None:
        self.tz = current_tz(self.db)
        self.scopes = scopes(self.db)
        self.applied = _stored(self.db, APPLIED_KEY)
        self.waiting = waiting(self.db)

    def _settled(self, key: str, on: bool, mac: str | None) -> bool:
        """The provider holds what the hours want now, for the device `mac` or for the whole scope."""
        entry = self.applied.get(key)
        if entry is None:
            return on
        refused = entry.get("refused", [])
        return entry.get("open", False) == on and (mac not in refused if mac else not refused)

    def _state(self, key: str, mac: str | None = None) -> dict[str, Any] | None:
        scope = self.scopes.get(key)
        if scope is None:
            return None
        on, changes_at = schedules.state(scope.schedule, self.now, self.tz)
        kind: HoursKind
        if SUSPENDED[scope.policy] not in self.policies:
            kind = "unsupported"
        elif not self.apply:
            kind = "dry_run"
        elif not self._settled(key, on, mac):
            kind = "applying"
        else:
            kind = "on" if on else "out"
        return {"state": kind, "in_hours": on, "changes_at": changes_at, "applies_by": None,
                "written": key in self.applied}

    def group(self, group_id: int) -> dict[str, Any] | None:
        return self._state(group_scope(group_id))

    def guests(self) -> dict[str, Any] | None:
        return self._state(GUESTS_SCOPE)

    def device(self, device: Device) -> dict[str, Any] | None:
        key = scope_of(device)
        found = self._state(key, device.mac) if key is not None else None
        pending = self.waiting.get(device.mac or "")
        if found is None or pending is None or found["state"] not in ("on", "out"):
            return found
        applies_by = datetime.fromisoformat(pending["until"]) if pending["until"] else None
        return {**found, "state": "applying", "applies_by": applies_by}


def view(db: Session, now: datetime | None = None) -> HoursView:
    # Imported here: both modules sit above the enforcement engine that imports this one.
    from app.providers.runtime import policies
    from app.syncmode import load_sync_mode

    return HoursView(db, now or datetime.now(UTC), policies(db), load_sync_mode(db) == "apply")


PolicyFor = Callable[[Device, Policy], Policy]


def policy_filter(db: Session, policies: frozenset[Policy], now: datetime) -> PolicyFor:
    """Maps a device's normal policy to the one it has now."""
    suspended = suspended_scopes(db, policies, now)

    def policy_now(device: Device, normal: Policy) -> Policy:
        key = GUESTS_SCOPE if normal is Policy.GUEST else group_scope(device.group_id or 0)
        return SUSPENDED[normal] if normal in SUSPENDED and key in suspended else normal

    return policy_now
