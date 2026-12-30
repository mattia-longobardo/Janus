import re

import pytest
from fastapi import HTTPException

from app.config import settings
from app.security import READ_ONLY_MESSAGE, WRITE_METHODS, is_admin, require_internal


def test_non_ascii_token_is_rejected_not_crashing(monkeypatch):
    monkeypatch.setattr(settings, "internal_token", "s3cret")
    with pytest.raises(HTTPException) as exc:
        require_internal("tökén")
    assert exc.value.status_code == 401
    require_internal("s3cret")


def test_non_ascii_header_over_http_is_401(client):
    response = client.get("/api/devices", headers={"X-Janus-Internal-Token": "tökén".encode()})
    assert response.status_code == 401


def _write_routes(app):
    # The OpenAPI document lists every mounted route, provider routers included.
    for path, operations in app.openapi()["paths"].items():
        for method in operations:
            if method.upper() in WRITE_METHODS:
                yield method.upper(), path


def _concrete(path: str) -> str:
    return re.sub(r"\{[^}]+\}", "1", path)


def test_is_admin_reads_better_auth_role_lists():
    assert is_admin("admin") and is_admin("user,admin") and is_admin(" admin ")
    assert not is_admin("user") and not is_admin("") and not is_admin(None) and not is_admin("administrator")


def test_every_write_route_refuses_the_user_role(viewer_client):
    routes = list(_write_routes(viewer_client.app))
    assert len(routes) > 20, "the route inventory looks wrong"
    for method, path in routes:
        response = viewer_client.request(method, _concrete(path), json={})
        assert response.status_code == 403, f"{method} {path} answered {response.status_code}"
        assert response.json()["detail"] == READ_ONLY_MESSAGE


def test_writes_without_a_role_are_refused(client):
    response = client.put("/api/settings", json={"time_format": "24h"}, headers={"X-Janus-Role": ""})
    assert response.status_code == 403


def test_the_user_role_can_still_read(viewer_client):
    for path in ("/api/devices", "/api/groups", "/api/settings", "/api/events", "/api/features"):
        assert viewer_client.get(path).status_code == 200, path


def test_the_admin_role_can_write(client):
    assert client.put("/api/settings", json={"time_format": "24h"}).status_code == 200


def test_the_token_is_checked_before_the_role(viewer_client):
    response = viewer_client.post("/api/groups", json={}, headers={"X-Janus-Internal-Token": "wrong"})
    assert response.status_code == 401
