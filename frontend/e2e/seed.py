"""Seed the e2e database through Janus' own code paths: the CSV importer and the sentinel recorder.

Run from backend/ with JANUS_DATABASE_URL set (start-local.sh does it). Documentation MACs only.
"""

from datetime import UTC, datetime, timedelta
from pathlib import Path

from app.db import SessionLocal
from app.importer import import_csv
from app.models import Device, Service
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
    db.commit()
    print(f"seed: imported {report.devices_created} devices, 13 pending, 1 risky service")
