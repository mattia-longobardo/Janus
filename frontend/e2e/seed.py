"""Seed the e2e database through Janus' own code paths: the CSV importer and the sentinel recorder.

Run from backend/ with JANUS_DATABASE_URL set (start-local.sh does it). Documentation MACs only.
"""

import os
from datetime import UTC, datetime, timedelta
from pathlib import Path

from app import authconfig
from app.db import SessionLocal
from app.importer import import_csv
from app.models import Access, Device, DeviceFact, Event, Group, Link, MaintenanceWindow, Service, Sighting
from app.netconfig import load_netconfig
from app.sentinel.observe import Observation
from app.sentinel.record import record_observation

CSV = Path(__file__).resolve().parents[2] / "backend" / "tests" / "fixtures" / "sample.csv"

with SessionLocal() as db:
    plan = load_netconfig(db).plan()
    report = import_csv(db, CSV.read_text(encoding="utf-8-sig"), plan)
    now = datetime.now(UTC)
    # Unknown devices seen on the LAN: they become pending with a device.new event (one per flow run and viewport).
    for n in range(1, 13):
        record_observation(db, Observation(mac=f"00:00:5E:00:53:A{n:X}", ip=f"192.168.1.{240 + n}", source="dhcp",
                                           hostname=f"new-tablet-{n}"), plan, now)
    record_observation(db, Observation(mac="02:00:5E:00:53:B1", ip="192.168.1.250", source="arp"), plan, now)
    # One approved device with a risky open service, so health markers show up.
    laptop = db.query(Device).filter(Device.mac == "00:00:5E:00:53:10").one()
    record_observation(db, Observation(mac=laptop.mac, ip=laptop.static_ip, source="arp"), plan, now - timedelta(seconds=5))
    db.add(Service(mac=laptop.mac, port=23, proto="tcp", state="open", service="telnet", risk="high",
                   risk_reason="telnet sends passwords in clear text", first_seen=now, last_seen=now))

    # A house with every state the pages draw: offline, blocked, LAN only, wrong address, guests, access hours.
    groups = {g.name: g for g in db.query(Group).all()}
    rows = [
        ("Living room TV", "People", 13, Access.authorized, True), ("Office printer", "People", 14, Access.lan_only, False),
        ("Kids tablet with a rather long name", "People", 15, Access.authorized, True), ("Old game console", "People", 16, Access.blocked, False),
        ("Hall switch", "Network", 3, Access.authorized, True), ("AP_ATTIC", "Network", 4, Access.authorized, True),
        ("Boiler meter", "Power meters", 121, Access.lan_only, True), ("Solar meter", "Power meters", 122, Access.lan_only, True),
        ("Kitchen bulb", "Smart home", 105, Access.lan_only, True), ("Thermostat", "Smart home", 106, Access.lan_only, False),
    ]
    for i, (name, group, host, access, online) in enumerate(rows):
        db.add(Device(mac=f"02:00:5E:00:53:{0x20 + i:02X}", name=name, hostname=name.lower().replace(" ", "-").replace("_", "-"), group_id=groups[group].id,
                      static_ip=f"192.168.1.{host}", access=access, vendor="Example Devices", online=online, last_ip=f"192.168.1.{host}",
                      first_seen=now - timedelta(days=40), last_seen=now - timedelta(minutes=1 if online else 3000)))
    for i, (name, online) in enumerate([("Anna's phone", True), ("Visitor laptop", False)]):
        db.add(Device(mac=f"02:00:5E:00:53:{0x40 + i:02X}", name=name, hostname=f"guest-{i}", access=Access.guest, private_mac=True, online=online,
                      last_ip=f"192.168.1.{235 + i}", first_seen=now - timedelta(days=2), last_seen=now - timedelta(hours=0 if online else 9),
                      guest_since=now - timedelta(days=2), guest_expires_at=now + timedelta(days=3) if online else None))
    db.flush()
    ap = db.query(Device).filter(Device.name == "AP_LIVING").one()
    switch = db.query(Device).filter(Device.name == "Hall switch").one()
    phone = db.query(Device).filter(Device.name == "PHONE_A").one()
    db.add_all([Link(source_id=switch.id, target_id=ap.id, kind="wired"), Link(source_id=ap.id, target_id=phone.id, kind="wifi"),
                Link(source_id=ap.id, target_id=laptop.id, kind="wifi")])
    for hours_ago in range(1, 170):
        if hours_ago % 24 not in (3, 4, 5, 6):
            db.add(Sighting(mac=laptop.mac, ip=laptop.static_ip, source="arp", ts=now - timedelta(hours=hours_ago)))
    for port, name, risk in [(22, "ssh", "none"), (80, "http", "warning")]:
        db.add(Service(mac=laptop.mac, port=port, proto="tcp", state="open", service=name, risk=risk,
                       risk_reason="unencrypted web page" if risk != "none" else None, first_seen=now, last_seen=now))
    for field, value, confidence in [("os", "Linux", 80), ("device_type", "laptop", 70), ("model", "Example Book 14", 60)]:
        db.add(DeviceFact(mac=laptop.mac, field=field, value=value, source="nmap", confidence=confidence, observed_at=now))
    # Never "now": tests that need the tag set their own hours.
    groups["Smart home"].access_hours = [{"days": [0, 1, 2, 3, 4], "from": "07:00", "to": "22:30"}, {"days": [5, 6], "from": "09:00", "to": "00:30"}]
    db.add(MaintenanceWindow(name="Router update", start_time=now.time().replace(hour=3, minute=0, second=0, microsecond=0), duration_min=30, days=64))
    for minutes, kind, payload in [
        (9, "infra.down", {"service": "dhcp", "provider": "Pi-hole"}), (7, "infra.up", {"service": "dhcp", "provider": "Pi-hole"}),
        (300, "hours.ended", {"group": "Smart home", "until": (now + timedelta(hours=5)).isoformat()}),
        (1500, "sync.applied", {"added": ["a", "b"], "removed": []}), (2900, "guest.expired", {"name": "Old visitor"}),
    ]:
        db.add(Event(type=kind, payload=payload, ts=now - timedelta(minutes=minutes)))
    # Answers until a test switches it off (e2e/faults.mjs).
    authconfig.save(db, None, [{"id": "test-idp", "name": "Test IdP", "client_id": "e2e", "client_secret": "e2e", "scopes": ["openid"],
                                "discovery_url": f"http://127.0.0.1:{os.environ['E2E_FAULTS_PORT']}/.well-known/openid-configuration"}])
    db.commit()
    print(f"seed: imported {report.devices_created} devices, 13 pending, 1 risky service")
