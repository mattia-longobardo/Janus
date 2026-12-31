"""Access hours end to end: the reservations they produce, the worker job, the API and what the UI is told."""
from contextlib import contextmanager
from datetime import UTC, datetime, time, timedelta
from types import SimpleNamespace

import pytest
from sqlalchemy import select

from app import access_hours, guests
from app.enforcement.reservations import desired_reservations
from app.models import Access, Device, Event, Group, MaintenanceWindow, Setting
from app.providers.base import Lease, Policy, ProviderError
from app.syncmode import set_sync_mode
from app.worker import hours_once, reconcile_once
from tests.fakes_provider import FakeStore, app_override_dhcp

ALL = frozenset({Policy.FULL, Policy.LAN_ONLY, Policy.GUEST, Policy.GUEST_LAN_ONLY})
UNIFI = frozenset({Policy.FULL, Policy.GUEST, Policy.BLOCKED})
WORK = [{"days": [0, 1, 2, 3, 4], "from": "08:00", "to": "19:00"}]
# 2026-12-31 is a Thursday; the default time zone is Europe/Rome (UTC+1).
IN_HOURS = datetime(2026, 12, 31, 17, 59, tzinfo=UTC)
OUT = datetime(2026, 12, 31, 18, 1, tzinfo=UTC)
MAC = "00:00:5E:00:53:%02X"


class LeaseStore(FakeStore):
    """FakeStore that also knows leases (LeaseTable), of 24 h."""

    def __init__(self, **kwargs) -> None:
        super().__init__(**kwargs)
        self.table: list[Lease] = []

    def leases(self) -> list[Lease]:
        return self.table

    def lease_seconds(self) -> int:
        return 86_400


@pytest.fixture
def world(db):
    group = Group(name="Work", color="#112233", icon="device", range_start="192.168.1.100", range_end="192.168.1.119",
                  default_access=Access.authorized, access_hours=WORK)
    db.add(group)
    db.flush()
    devices = {}
    for n, access in enumerate([Access.authorized, Access.lan_only, Access.blocked, Access.pending], start=1):
        ip = f"192.168.1.{99 + n}" if access is not Access.pending else None
        devices[access] = Device(mac=MAC % n, name=access.value, hostname=access.value.replace("_", "-"), access=access,
                                 static_ip=ip, group=None if access is Access.pending else group)
    devices[Access.guest] = Device(mac=MAC % 9, name="guest", hostname="guest", access=Access.guest, guest_since=IN_HOURS)
    db.add_all(devices.values())
    set_sync_mode(db, "apply", "test")
    db.commit()
    store = LeaseStore()

    @contextmanager
    def session():
        yield db

    return SimpleNamespace(db=db, group=group, devices=devices, store=store, session=session,
                           dhcp=lambda _db: ("fake", ALL, lambda: store))


def _policies(db, now, policies=ALL):
    return {r.mac: r.policy for r in desired_reservations(db, policies, now)}


def _policy_on(store, mac):
    return next((e.reservation.policy for e in store.entries if e.mac == mac), None)


def _events(db, *types):
    return list(db.scalars(select(Event).where(Event.type.in_(types)).order_by(Event.id)))


def test_only_authorized_devices_lose_the_internet_out_of_hours(world):
    inside, outside = _policies(world.db, IN_HOURS), _policies(world.db, OUT)
    authorized, lan_only = MAC % 1, MAC % 2
    assert inside == {authorized: Policy.FULL, lan_only: Policy.LAN_ONLY, MAC % 9: Policy.GUEST}
    # Blocked and pending stay out of the list, LAN only does not change, the guests have no hours of their own.
    assert outside == {authorized: Policy.LAN_ONLY, lan_only: Policy.LAN_ONLY, MAC % 9: Policy.GUEST}
    assert world.devices[Access.authorized].access is Access.authorized


def test_guests_follow_their_own_hours(world):
    guests.SETTINGS.update(world.db, {"access_hours": WORK})
    world.group.access_hours = None
    world.db.flush()
    assert _policies(world.db, OUT)[MAC % 9] is Policy.GUEST_LAN_ONLY
    assert _policies(world.db, OUT)[MAC % 1] is Policy.FULL


def test_an_unsupported_provider_keeps_the_normal_policy_and_never_blocks(world):
    guests.SETTINGS.update(world.db, {"access_hours": WORK})
    wanted = _policies(world.db, OUT, UNIFI)
    assert wanted[MAC % 1] is Policy.FULL and wanted[MAC % 9] is Policy.GUEST
    view = access_hours.HoursView(world.db, OUT, UNIFI, apply=True)
    assert view.device(world.devices[Access.authorized])["state"] == "unsupported"
    assert view.guests()["state"] == "unsupported"
    assert hours_once(world.session, lambda _db: ("fake", UNIFI, lambda: world.store), OUT) is False
    assert world.store.writes == []


def test_the_job_writes_the_change_once_and_logs_one_event_per_group(world):
    reconcile_once(world.session, world.dhcp, now=IN_HOURS)
    world.store.writes.clear()
    assert hours_once(world.session, world.dhcp, IN_HOURS) is False
    assert hours_once(world.session, world.dhcp, OUT) is True
    assert [kind for kind, _ in world.store.writes] == ["remove", "add"]
    assert world.store.writes[1][1].endswith("lan_only")
    assert hours_once(world.session, world.dhcp, OUT + timedelta(minutes=1)) is False
    ended, = _events(world.db, "hours.ended")
    assert ended.payload == {"group": "Work", "guests": False, "until": "2027-01-01T07:00:00+00:00"}
    assert hours_once(world.session, world.dhcp, OUT + timedelta(hours=14)) is True
    assert _events(world.db, "hours.started")[0].payload["group"] == "Work"
    assert world.store.entries and all(e.reservation.policy is not Policy.LAN_ONLY for e in world.store.entries
                                       if e.mac == MAC % 1)


def test_nothing_is_written_in_dry_run(world):
    set_sync_mode(world.db, "dry-run", "test")
    assert hours_once(world.session, world.dhcp, OUT) is False
    reconcile_once(world.session, world.dhcp, now=OUT)
    assert world.store.writes == [] and _events(world.db, "hours.ended") == []
    state = access_hours.HoursView(world.db, OUT, ALL, apply=False).group(world.group.id)
    assert state["state"] == "dry_run" and state["in_hours"] is False and state["written"] is False


def test_nothing_is_written_while_maintenance_pauses_the_sync(world):
    world.db.add(MaintenanceWindow(name="reboot", start_time=time(19, 0), duration_min=15, days=127))
    world.db.flush()
    assert hours_once(world.session, world.dhcp, OUT) is False and world.store.writes == []
    assert access_hours.HoursView(world.db, OUT, ALL, apply=True).group(world.group.id)["state"] == "applying"
    assert hours_once(world.session, world.dhcp, OUT + timedelta(minutes=20)) is True


def _reopened(world, now):
    view = access_hours.HoursView(world.db, now, ALL, apply=True)
    return view.group(world.group.id)["state"], view.device(world.devices[Access.authorized])["state"]


def test_a_reopening_paused_by_maintenance_is_applying_until_it_is_written(world):
    hours_once(world.session, world.dhcp, OUT)
    reopening = OUT + timedelta(hours=13)   # 08:01 in Rome, inside the window
    world.db.add(MaintenanceWindow(name="router", start_time=time(7, 50), duration_min=30, days=127))
    world.db.flush()
    assert hours_once(world.session, world.dhcp, reopening) is False
    assert _policy_on(world.store, MAC % 1) is Policy.LAN_ONLY
    assert _reopened(world, reopening) == ("applying", "applying")
    after = reopening + timedelta(minutes=30)
    assert hours_once(world.session, world.dhcp, after) is True
    assert _policy_on(world.store, MAC % 1) is Policy.FULL and _reopened(world, after) == ("on", "on")


def test_a_reopening_on_an_unreachable_provider_is_applying_until_it_is_written(world):
    hours_once(world.session, world.dhcp, OUT)
    reopening = OUT + timedelta(hours=13)
    world.store.fail = True
    assert hours_once(world.session, world.dhcp, reopening) is True
    assert _policy_on(world.store, MAC % 1) is Policy.LAN_ONLY
    assert _reopened(world, reopening) == ("applying", "applying")
    world.store.fail = False
    hours_once(world.session, world.dhcp, reopening + timedelta(minutes=1))
    assert _policy_on(world.store, MAC % 1) is Policy.FULL
    assert _reopened(world, reopening + timedelta(minutes=1)) == ("on", "on")


def _colleague(world):
    device = Device(mac=MAC % 5, name="colleague", hostname="colleague", access=Access.authorized,
                    static_ip="192.168.1.110", group=world.group)
    world.db.add(device)
    world.db.flush()
    return device


@pytest.mark.parametrize("start,then,policy,settled", [
    (IN_HOURS, OUT, Policy.LAN_ONLY, "out"),
    (OUT, OUT + timedelta(hours=13), Policy.FULL, "on"),
])
def test_a_refused_row_is_tried_again_within_a_minute(world, start, then, policy, settled):
    refused, written = world.devices[Access.authorized], _colleague(world)
    reconcile_once(world.session, world.dhcp, now=start)
    world.store.reject = {refused.mac}
    assert hours_once(world.session, world.dhcp, then) is True
    assert _policy_on(world.store, refused.mac) is None and _policy_on(world.store, written.mac) is policy
    view = access_hours.HoursView(world.db, then, ALL, apply=True)
    assert view.group(world.group.id)["state"] == "applying" and view.device(refused)["state"] == "applying"
    assert view.device(written)["state"] == settled   # its own row is right

    world.store.reject = set()
    later = then + timedelta(minutes=1)
    assert hours_once(world.session, world.dhcp, later) is True
    assert _policy_on(world.store, refused.mac) is policy
    view = access_hours.HoursView(world.db, later, ALL, apply=True)
    assert view.group(world.group.id)["state"] == view.device(refused)["state"] == settled
    assert hours_once(world.session, world.dhcp, later + timedelta(minutes=1)) is False


def test_a_row_accepted_at_a_later_try_still_waits_for_the_lease(world):
    device = world.devices[Access.authorized]
    reconcile_once(world.session, world.dhcp, now=IN_HOURS)
    world.store.table = [Lease(device.mac, "192.168.1.100", OUT + timedelta(hours=22))]
    world.store.reject = {device.mac}
    hours_once(world.session, world.dhcp, OUT)
    world.store.reject = set()
    accepted = OUT + timedelta(minutes=1)
    hours_once(world.session, world.dhcp, accepted)
    found = access_hours.HoursView(world.db, accepted, ALL, apply=True).device(device)
    assert (found["state"], found["applies_by"]) == ("applying", OUT + timedelta(hours=10))


def test_a_permanent_refusal_is_reported_once_per_change(world):
    refused = world.devices[Access.authorized]
    _colleague(world)
    reconcile_once(world.session, world.dhcp, now=IN_HOURS)
    world.store.reject = {refused.mac}
    reopening = OUT + timedelta(hours=13)
    for start in (OUT, reopening):
        for minute in range(10):
            assert hours_once(world.session, world.dhcp, start + timedelta(minutes=minute)) is True
    assert [e.payload["failed"][0].split(" failed")[0].rsplit(",", 1)[1] for e in _events(world.db, "sync.failed")] == [
        "lan_only", "full"]
    assert [e.type for e in _events(world.db, "hours.ended", "hours.started")] == ["hours.ended", "hours.started"]
    # Hours that end again before the refusal is solved suspend the others as usual.
    assert hours_once(world.session, world.dhcp, OUT + timedelta(days=1)) is True
    assert _policy_on(world.store, MAC % 5) is Policy.LAN_ONLY


def test_an_unreachable_provider_is_retried(world):
    world.store.fail = True
    assert hours_once(world.session, world.dhcp, OUT) is True
    assert _events(world.db, "hours.ended") == []
    world.store.fail = False
    hours_once(world.session, world.dhcp, OUT + timedelta(minutes=1))
    assert len(_events(world.db, "hours.ended")) == 1


def test_a_device_is_applying_until_it_renews(world):
    device = world.devices[Access.authorized]
    reconcile_once(world.session, world.dhcp, now=IN_HOURS)
    granted = OUT - timedelta(hours=2)
    world.store.table = [Lease(device.mac, "192.168.1.100", granted + timedelta(hours=24))]
    hours_once(world.session, world.dhcp, OUT)
    found = access_hours.HoursView(world.db, OUT, ALL, apply=True).device(device)
    assert (found["state"], found["applies_by"]) == ("applying", granted + timedelta(hours=12))
    later = OUT + timedelta(hours=11)
    world.store.table = [Lease(device.mac, "192.168.1.100", later + timedelta(hours=24))]
    hours_once(world.session, world.dhcp, later)
    assert access_hours.HoursView(world.db, later, ALL, apply=True).device(device)["state"] == "out"


def test_a_device_without_a_lease_has_nothing_to_wait_for(world):
    reconcile_once(world.session, world.dhcp, now=IN_HOURS)
    hours_once(world.session, world.dhcp, OUT)
    assert access_hours.waiting(world.db) == {}


@pytest.mark.parametrize("expires,lease_s,until", [
    (None, None, None),                                                       # an infinite lease never renews
    (OUT + timedelta(hours=3), 86_400, OUT + timedelta(hours=3)),             # past half: at worst when it expires
    (OUT + timedelta(hours=20), 3_600, OUT + timedelta(hours=19.5)),          # granted with an older, longer lease time
])
def test_when_a_waiting_device_takes_the_change(world, expires, lease_s, until):
    world.db.merge(Setting(key=access_hours.WAITING_KEY, value={MAC % 1: {"since": OUT.isoformat(), "until": None}}))
    access_hours.refresh_waiting(world.db, [Lease(MAC % 1, "192.168.1.100", expires)], lease_s, OUT)
    assert access_hours.waiting(world.db)[MAC % 1]["until"] == (until.isoformat() if until else None)


def test_a_failed_lease_reading_is_not_an_outage(world):
    reconcile_once(world.session, world.dhcp, now=IN_HOURS)

    def broken():
        raise ProviderError("leases unreadable", status=500)

    world.store.leases = broken
    assert hours_once(world.session, world.dhcp, OUT) is True
    assert MAC % 1 in access_hours.waiting(world.db) and _events(world.db, "infra.down") == []


def test_removing_the_hours_gives_the_internet_back(world):
    hours_once(world.session, world.dhcp, OUT)
    world.group.access_hours = None
    world.db.flush()
    assert hours_once(world.session, world.dhcp, OUT) is True
    assert _events(world.db, "hours.started")[0].payload == {"group": "Work", "guests": False, "until": None}


def test_group_api_stores_validates_and_reports_the_hours(client, world):
    url = f"/api/groups/{world.group.id}"
    assert client.get("/api/groups").json()[0]["access_hours"] == WORK
    body = client.patch(url, json={"access_hours": [{"days": [5, 4], "from": "20:00", "to": "01:00"}]}).json()
    assert body["access_hours"] == [{"days": [4, 5], "from": "20:00", "to": "01:00"}]
    assert body["hours"]["state"] == "unsupported"   # no DHCP provider in this test: nothing applies them
    assert client.patch(url, json={"access_hours": []}).status_code == 422
    assert client.patch(url, json={"name": "Office"}).json()["access_hours"] is not None
    assert client.patch(url, json={"access_hours": None}).json()["hours"] is None


def test_new_hours_are_refused_when_the_provider_cannot_apply_them(client, world, monkeypatch):
    monkeypatch.setattr("app.api.groups.policies", lambda _db: UNIFI)
    url = f"/api/groups/{world.group.id}"
    assert client.patch(url, json={"access_hours": [{"days": [1], "from": "08:00", "to": "09:00"}]}).status_code == 200
    client.patch(url, json={"access_hours": None})
    refused = client.patch(url, json={"access_hours": WORK})
    assert refused.status_code == 409 and "does not support access hours" in refused.json()["detail"]
    assert client.put("/api/guests/settings", json={"access_hours": WORK}).status_code == 409


def test_guest_settings_api(client, world):
    app_override_dhcp(client, ("fake", ALL, lambda: world.store))
    view = client.put("/api/guests/settings", json={"access_hours": WORK}).json()
    assert view["access_hours"] == WORK and view["hours"]["in_hours"] in (True, False)
    assert client.get("/api/guests").json()[0]["hours"] is not None
    assert client.put("/api/guests/settings", json={"access_hours": [{"days": [9]}]}).status_code == 422
    assert client.put("/api/guests/settings", json={"access_hours": None}).json()["hours"] is None


def test_a_viewer_cannot_change_the_hours(viewer_client, world):
    assert viewer_client.patch(f"/api/groups/{world.group.id}", json={"access_hours": None}).status_code == 403
