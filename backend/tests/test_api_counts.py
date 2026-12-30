from sqlalchemy import event

from app.models import Access, Device, Group


def _device(n: int, access: Access, group=None) -> Device:
    return Device(mac=f"00:00:5E:00:53:{n:02X}", name=f"D{n}", hostname=f"d{n}", access=access, group=group)


def test_counts_match_the_sidebar_rules(client, db):
    db.add_all([_device(1, Access.authorized), _device(2, Access.lan_only), _device(3, Access.blocked),
                _device(4, Access.pending), _device(5, Access.pending), _device(6, Access.guest)])
    db.flush()
    assert client.get("/api/counts").json() == {"devices": 3, "pending": 2, "guests": 1}
    # Same meaning as the device list: /devices leaves guests out and includes pending.
    listed = client.get("/api/devices").json()
    assert len([d for d in listed if d["access"] != "pending"]) == 3


def test_counts_on_an_empty_inventory(client):
    assert client.get("/api/counts").json() == {"devices": 0, "pending": 0, "guests": 0}


def test_list_groups_counts_members_in_one_query(client, db):
    groups = [Group(name=f"G{i}", color="#112233", icon="device", range_start=f"192.168.1.{10 * i}",
                    range_end=f"192.168.1.{10 * i + 9}", default_access=Access.authorized) for i in range(1, 6)]
    db.add_all(groups)
    db.flush()
    db.add_all([_device(1, Access.authorized, groups[0]), _device(2, Access.authorized, groups[0]),
                _device(3, Access.lan_only, groups[2])])
    db.flush()
    statements: list[str] = []
    listen = lambda *args: statements.append(args[2])  # noqa: E731
    event.listen(db.get_bind(), "before_cursor_execute", listen)
    try:
        body = client.get("/api/groups").json()
    finally:
        event.remove(db.get_bind(), "before_cursor_execute", listen)
    assert {g["name"]: g["device_count"] for g in body} == {"G1": 2, "G2": 0, "G3": 1, "G4": 0, "G5": 0}
    assert sum("count(" in s.lower() for s in statements) == 1, statements
