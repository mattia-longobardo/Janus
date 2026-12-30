from datetime import datetime
from typing import Any

from sqlalchemy.orm import Session

from app.event_types import KNOWN
from app.models import Event


def record_event(
    db: Session, type: str, mac: str | None = None, payload: dict[str, Any] | None = None, *, ts: datetime | None = None
) -> Event:
    if type not in KNOWN:
        raise ValueError(f"unknown event type {type!r}: add it to app/event_types.py")
    event = Event(type=type, mac=mac, payload=payload or {})
    if ts is not None:
        event.ts = ts
    db.add(event)
    db.flush()
    return event
