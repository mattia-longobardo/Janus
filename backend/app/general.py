from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy.orm import Session

from app.config import settings
from app.models import Setting

TIMEZONE_KEY = "general.timezone"


LANGUAGE_KEY = "general.language"
LANGUAGES = ("en", "it")
DEFAULT_LANGUAGE = "en"


def instance_language(db: Session) -> str:
    """Language of what Janus writes outside a browser (email and Gotify); each browser picks its own."""
    row = db.get(Setting, LANGUAGE_KEY)
    return row.value if row is not None and row.value in LANGUAGES else DEFAULT_LANGUAGE


def current_tz(db: Session) -> ZoneInfo:
    row = db.get(Setting, TIMEZONE_KEY)
    name = row.value if row is not None and isinstance(row.value, str) and row.value else settings.timezone
    try:
        return ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError):
        return ZoneInfo("UTC")
