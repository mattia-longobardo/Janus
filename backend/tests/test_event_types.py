import ast
from pathlib import Path

import pytest

from app import event_types
from app.events import record_event
from app.notify.catalog import CATALOG

APP = Path(__file__).resolve().parents[1] / "app"
GENERATED = Path(__file__).resolve().parents[2] / "frontend" / "lib" / "event-types.generated.ts"


def test_frontend_copy_matches_the_backend_catalogue():
    """Feature 3: the event log filter is generated from the backend list; regenerate it when this fails."""
    assert GENERATED.read_text(encoding="utf-8") == event_types.typescript(), (
        "run from backend/: python -m app.event_types > ../frontend/lib/event-types.generated.ts")


def test_every_notifiable_type_is_a_known_event():
    assert set(CATALOG) <= event_types.KNOWN


def test_types_are_unique():
    assert len(event_types.EVENT_TYPES) == len(event_types.KNOWN)


def _literal_types() -> set[str]:
    """Every string literal passed (directly or in a conditional) as the type of record_event in app/."""
    found: set[str] = set()
    for path in APP.rglob("*.py"):
        for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
            if isinstance(node, ast.Call) and getattr(node.func, "id", None) == "record_event" and len(node.args) > 1:
                for sub in ast.walk(node.args[1]):
                    if isinstance(sub, ast.Constant) and isinstance(sub.value, str):
                        found.add(sub.value)
    return found


def test_every_recorded_literal_type_is_known():
    literals = _literal_types()
    assert {"sync.mode", "group.compacted", "settings.network", "maintenance.end"} <= literals
    assert literals <= event_types.KNOWN | {"guest."}, literals - event_types.KNOWN


def test_unknown_types_are_refused(db):
    with pytest.raises(ValueError, match="unknown event type"):
        record_event(db, "device.teleported", None, {})
