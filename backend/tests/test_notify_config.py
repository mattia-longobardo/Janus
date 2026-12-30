import pytest

from app.config import settings
from app.notify import config as nc
from app.notify.channels import EmailChannel, GotifyChannel
from app.settingsstore import SettingsError


@pytest.fixture(autouse=True)
def _env(monkeypatch):
    monkeypatch.setattr(settings, "internal_token", "test-token")
    for name, value in {"gotify_url": "", "gotify_token": "", "smtp_host": "", "smtp_sender": "",
                        "smtp_user": "", "smtp_password": "", "notify_email": ""}.items():
        monkeypatch.setattr(settings, name, value)


def test_nothing_configured_means_no_channel_ready(db):
    assert nc.channel_ready(db) == {"email": False, "gotify": False}


def test_settings_page_values_take_effect_without_restart(db):
    nc.GOTIFY.update(db, {"url": "https://gotify.example/", "token": "t1"})
    senders = nc.build_senders(db)
    assert isinstance(senders["gotify"], GotifyChannel)
    assert (senders["gotify"].url, senders["gotify"].token) == ("https://gotify.example", "t1")
    nc.GOTIFY.update(db, {"token": "t2"})
    assert nc.build_senders(db)["gotify"].token == "t2"
    assert nc.channel_ready(db)["gotify"] is True


def test_email_needs_host_sender_and_recipient(db, monkeypatch):
    nc.EMAIL.update(db, {"host": "smtp.example", "port": 587, "security": "starttls", "sender": "janus@example.org"})
    assert nc.channel_ready(db)["email"] is False
    monkeypatch.setattr(settings, "notify_email", "me@example.org")
    assert nc.channel_ready(db)["email"] is True
    email = nc.build_senders(db)["email"]
    assert isinstance(email, EmailChannel) and email.security == "starttls"


def test_invalid_values_are_refused(db):
    with pytest.raises(SettingsError, match="url:"):
        nc.GOTIFY.update(db, {"url": "gotify.example"})
    with pytest.raises(SettingsError, match="security:"):
        nc.EMAIL.update(db, {"security": "tls13"})
    with pytest.raises(SettingsError, match="port:"):
        nc.EMAIL.update(db, {"port": 70000})


def test_smtp_host_has_no_hardcoded_default():
    from app.config import Settings

    assert Settings.model_fields["smtp_host"].default == ""


# SEC-02: a secret only ever goes to the destination it was entered for.

def test_changing_the_gotify_url_clears_the_saved_token(db):
    nc.GOTIFY.update(db, {"url": "https://gotify.example", "token": "t1"})
    nc.GOTIFY.update(db, {"url": "https://other.example"})
    assert nc.GOTIFY.load(db)["token"] == ""
    assert nc.GOTIFY.view(db)["token"] is False


def test_changing_the_gotify_url_with_a_new_token_keeps_it(db):
    nc.GOTIFY.update(db, {"url": "https://gotify.example", "token": "t1"})
    nc.GOTIFY.update(db, {"url": "https://other.example", "token": "t2"})
    assert nc.GOTIFY.load(db)["token"] == "t2"


def test_same_gotify_url_keeps_the_token(db):
    nc.GOTIFY.update(db, {"url": "https://gotify.example", "token": "t1"})
    nc.GOTIFY.update(db, {"url": "https://gotify.example/"})
    assert nc.GOTIFY.load(db)["token"] == "t1"


def test_env_smtp_password_is_not_sent_to_another_host(db, monkeypatch):
    monkeypatch.setattr(settings, "smtp_host", "smtp.env.example")
    monkeypatch.setattr(settings, "smtp_password", "env-pass")
    assert nc.EMAIL.load(db)["password"] == "env-pass"
    nc.EMAIL.update(db, {"host": "smtp.attacker.example"})
    assert nc.EMAIL.load(db)["password"] == ""
    nc.EMAIL.update(db, {"host": "smtp.env.example"})
    assert nc.EMAIL.load(db)["password"] == "env-pass"


@pytest.mark.parametrize("change", [{"security": "none"}, {"port": 2525}])
def test_changing_the_smtp_port_or_security_clears_the_saved_password(db, change):
    nc.EMAIL.update(db, {"host": "smtp.example", "port": 465, "security": "ssl", "password": "p1"})
    nc.EMAIL.update(db, change)
    assert nc.EMAIL.load(db)["password"] == ""
    assert nc.EMAIL.view(db)["password"] is False
    nc.EMAIL.update(db, {"port": 587, "security": "starttls", "password": "p2"})
    assert nc.EMAIL.load(db)["password"] == "p2"


def test_same_smtp_destination_keeps_the_password(db):
    nc.EMAIL.update(db, {"host": "smtp.example", "port": 587, "security": "starttls", "password": "p1"})
    nc.EMAIL.update(db, {"host": "smtp.example", "port": "587", "security": "starttls", "sender": "janus@example.org"})
    assert nc.EMAIL.load(db)["password"] == "p1"


@pytest.mark.parametrize("change", [{"security": "none"}, {"port": 2525}])
def test_env_smtp_password_is_not_sent_over_another_port_or_security(db, monkeypatch, change):
    monkeypatch.setattr(settings, "smtp_host", "smtp.env.example")
    monkeypatch.setattr(settings, "smtp_password", "env-pass")
    nc.EMAIL.update(db, change)
    assert nc.EMAIL.load(db)["password"] == ""
    nc.EMAIL.update(db, {name: None for name in change})
    assert nc.EMAIL.load(db)["password"] == "env-pass"


def test_env_token_retyped_for_another_gotify_is_stored(db, monkeypatch):
    monkeypatch.setattr(settings, "gotify_url", "https://gotify.env.example")
    monkeypatch.setattr(settings, "gotify_token", "env-token")
    nc.GOTIFY.update(db, {"url": "https://gotify.other.example", "token": "env-token"})
    assert nc.GOTIFY.load(db)["token"] == "env-token"
