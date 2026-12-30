"""Encryption of the secrets stored in the `settings` table (provider passwords, OIDC secrets, Gotify, SMTP).

The key is derived from `JANUS_SECRET_KEY`. Installs from before it existed sealed their secrets with a key derived
from `JANUS_INTERNAL_TOKEN`; those still open while the token is set (legacy key), and `janus reseal` re-encrypts
them with the dedicated key so the token can stay in the `janus` container only (PERS-1090 SEC-08).
"""
import base64
import logging
from dataclasses import dataclass
from typing import Any

from cryptography.fernet import Fernet, InvalidToken, MultiFernet
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings

PREFIX = "fernet:"
log = logging.getLogger(__name__)


class SecretBoxError(RuntimeError):
    pass


def _derive(material: str) -> Fernet:
    key = HKDF(algorithm=hashes.SHA256(), length=32, salt=None, info=b"janus-settings-v1").derive(material.encode())
    return Fernet(base64.urlsafe_b64encode(key))


def _keys() -> list[Fernet]:
    """Primary key first: JANUS_SECRET_KEY, or the internal token on an install that has not set it yet."""
    materials = [m for m in (settings.secret_key, settings.internal_token) if m]
    if not materials:
        raise SecretBoxError("set JANUS_SECRET_KEY to store secrets")
    return [_derive(m) for m in dict.fromkeys(materials)]


def _box() -> MultiFernet:
    return MultiFernet(_keys())


def seal(plain: str) -> str:
    if not settings.secret_key:
        log.warning("JANUS_SECRET_KEY is not set: sealing with the legacy key derived from JANUS_INTERNAL_TOKEN")
    return PREFIX + _box().encrypt(plain.encode()).decode()


def unseal(token: str) -> str | None:
    if not token.startswith(PREFIX):
        return None
    try:
        return _box().decrypt(token[len(PREFIX):].encode()).decode()
    except (InvalidToken, SecretBoxError):
        log.warning("stored secret cannot be decrypted; was the key rotated?")
        return None


@dataclass
class ResealReport:
    resealed: int = 0    # opened with the legacy key, now sealed with JANUS_SECRET_KEY
    current: int = 0     # already sealed with JANUS_SECRET_KEY
    unreadable: int = 0  # opened with neither key: left as they are (they read as unset)
    settings: list[str] | None = None


def _walk(value: Any, fix) -> Any:
    if isinstance(value, dict):
        return {k: _walk(v, fix) for k, v in value.items()}
    if isinstance(value, list):
        return [_walk(v, fix) for v in value]
    if isinstance(value, str) and value.startswith(PREFIX):
        return fix(value)
    return value


def reseal_all(db: Session) -> ResealReport:
    """Re-encrypt every stored secret with JANUS_SECRET_KEY. Idempotent; the caller commits."""
    from app.models import Setting

    if not settings.secret_key:
        raise SecretBoxError("set JANUS_SECRET_KEY before re-sealing")
    primary = _derive(settings.secret_key)
    box = _box()
    report = ResealReport(settings=[])

    def fix(token: str) -> str:
        raw = token[len(PREFIX):].encode()
        try:
            primary.decrypt(raw)
            report.current += 1
            return token
        except InvalidToken:
            pass
        try:
            rotated = box.rotate(raw)
        except InvalidToken:
            report.unreadable += 1
            return token
        report.resealed += 1
        return PREFIX + rotated.decode()

    for row in db.scalars(select(Setting).order_by(Setting.key)):
        before = report.resealed
        value = _walk(row.value, fix)
        if report.resealed != before:
            row.value = value
            report.settings.append(row.key)
    db.flush()
    return report
