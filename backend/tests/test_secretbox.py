import json

import pytest

from app import cli, secretbox
from app.config import settings
from app.models import Setting


@pytest.fixture(autouse=True)
def _keys(monkeypatch):
    monkeypatch.setattr(settings, "internal_token", "legacy-token")
    monkeypatch.setattr(settings, "secret_key", "")


def _legacy_sealed(plain: str) -> str:
    return secretbox.seal(plain)   # no JANUS_SECRET_KEY yet: the pre-SEC-08 behaviour


def test_dedicated_key_seals_and_the_token_alone_cannot_open(monkeypatch):
    monkeypatch.setattr(settings, "secret_key", "dedicated-key")
    token = secretbox.seal("pw")
    assert secretbox.unseal(token) == "pw"
    monkeypatch.setattr(settings, "secret_key", "")
    assert secretbox.unseal(token) is None


def test_legacy_values_still_open_with_the_dedicated_key_set(monkeypatch):
    old = _legacy_sealed("pw")
    monkeypatch.setattr(settings, "secret_key", "dedicated-key")
    assert secretbox.unseal(old) == "pw"


def test_without_any_key_sealing_fails(monkeypatch):
    monkeypatch.setattr(settings, "internal_token", "")
    with pytest.raises(secretbox.SecretBoxError):
        secretbox.seal("pw")


def test_reseal_moves_every_stored_secret_to_the_dedicated_key(db, monkeypatch):
    nested = {"dhcp": {"kind": "pihole", "config": {"url": "http://192.168.1.2", "password": _legacy_sealed("p1")}},
              "dns": None}
    oidc = {"providers": [{"id": "kc", "client_secret": _legacy_sealed("p2")}]}
    db.add_all([Setting(key="providers.config", value=nested), Setting(key="auth.config", value=oidc),
                Setting(key="notify.gotify", value={"token": "fernet:garbage"}), Setting(key="general.timezone", value="UTC")])
    db.flush()
    monkeypatch.setattr(settings, "secret_key", "dedicated-key")
    report = secretbox.reseal_all(db)
    assert (report.resealed, report.current, report.unreadable) == (2, 0, 1)
    assert report.settings == ["auth.config", "providers.config"]
    # The token is no longer needed to read them (worker and sentinel do not receive it).
    monkeypatch.setattr(settings, "internal_token", "")
    assert secretbox.unseal(db.get(Setting, "providers.config").value["dhcp"]["config"]["password"]) == "p1"
    assert secretbox.unseal(db.get(Setting, "auth.config").value["providers"][0]["client_secret"]) == "p2"
    again = secretbox.reseal_all(db)
    assert (again.resealed, again.current) == (0, 2)


def test_reseal_needs_the_dedicated_key(db):
    with pytest.raises(secretbox.SecretBoxError):
        secretbox.reseal_all(db)


def test_cli_reseal(db, monkeypatch, capsys):
    from contextlib import nullcontext

    monkeypatch.setattr(cli, "SessionLocal", lambda: nullcontext(db))
    assert cli.main(["reseal"]) == 2
    db.add(Setting(key="notify.email", value={"password": _legacy_sealed("smtp")}))
    db.flush()
    monkeypatch.setattr(settings, "secret_key", "dedicated-key")
    capsys.readouterr()
    assert cli.main(["reseal"]) == 0
    out = capsys.readouterr().out
    assert json.loads(out.removeprefix("reseal: "))["resealed"] == 1
    assert "smtp" not in out
    assert cli.main(["reseal", "--quiet"]) == 0
    assert capsys.readouterr().out == ""
