"""Last delivery result per notification channel (Setting `notify.delivery`), shown on the Notifications page."""

from datetime import datetime
from typing import Any

from sqlalchemy.orm import Session

from app.models import Setting
from app.notify.catalog import CHANNELS

DELIVERY_KEY = "notify.delivery"
MAX_ERROR = 300
EMPTY = {"last_success_at": None, "last_failure_at": None, "last_error": None}


def load_delivery(db: Session) -> dict[str, dict[str, Any]]:
    """Every channel with its last success, last failure and the error of that failure (null when never)."""
    row = db.get(Setting, DELIVERY_KEY)
    stored = row.value if row is not None and isinstance(row.value, dict) else {}
    return {channel: {**EMPTY, **(stored.get(channel) or {})} for channel in CHANNELS}


def mark(delivery: dict[str, dict[str, Any]], channel: str, now: datetime, error: str | None = None) -> None:
    """Record one final outcome: a delivery, or a failure after the last retry (permanent errors fail at once)."""
    state = {**EMPTY, **delivery.get(channel, {})}
    if error is None:
        state["last_success_at"] = now.isoformat()
    else:
        state["last_failure_at"] = now.isoformat()
        state["last_error"] = error[:MAX_ERROR]
    delivery[channel] = state


def save_delivery(db: Session, delivery: dict[str, dict[str, Any]]) -> None:
    db.merge(Setting(key=DELIVERY_KEY, value=delivery))
