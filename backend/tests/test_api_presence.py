from datetime import UTC, datetime, timedelta

from app.models import Access, Device, Sighting

MAC = "00:00:5E:00:53:60"


def _device(db, last_seen):
    device = Device(mac=MAC, name="TV", hostname="tv", static_ip=None, access=Access.authorized, online=True,
                    last_seen=last_seen)
    db.add(device)
    db.flush()
    return device


def test_presence_returns_the_periods_of_the_requested_range(client, db):
    now = datetime.now(UTC)
    device = _device(db, now - timedelta(minutes=1))
    db.add_all([Sighting(mac=MAC, ip="192.168.1.50", source="arp", ts=now - timedelta(minutes=m)) for m in (20, 10)])
    db.add(Sighting(mac=MAC, ip="192.168.1.50", source="arp", ts=now - timedelta(hours=30)))
    db.flush()
    body = client.get(f"/api/devices/{device.id}/presence?hours=2").json()
    assert datetime.fromisoformat(body["end"]) - datetime.fromisoformat(body["start"]) == timedelta(hours=2)
    [period] = body["periods"]
    assert datetime.fromisoformat(period["start"]) == now - timedelta(minutes=20)
    assert datetime.fromisoformat(period["end"]) == now - timedelta(minutes=1)


def test_presence_range_is_bounded(client, db):
    device = _device(db, None)
    assert client.get(f"/api/devices/{device.id}/presence?hours=0").status_code == 422
    assert client.get(f"/api/devices/{device.id}/presence?hours=169").status_code == 422
    assert client.get(f"/api/devices/{device.id}/presence").json()["periods"] == []


def test_presence_of_an_unknown_device_is_404(client):
    assert client.get("/api/devices/00000000-0000-0000-0000-000000000000/presence").status_code == 404


def test_viewers_can_read_the_presence(viewer_client, db):
    device = _device(db, None)
    assert viewer_client.get(f"/api/devices/{device.id}/presence").status_code == 200
