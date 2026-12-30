from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from typing import Any, Literal

from sqlalchemy.orm import Session

from app import secretbox
from app.models import Setting


class SettingsError(ValueError):
    pass


@dataclass(frozen=True)
class StoreField:
    name: str
    default: Callable[[], Any]
    secret: bool = False
    validate: Callable[[Any], Any] | None = None
    # Where the secrets go (a URL, an SMTP host, port and security). SEC-02: changing it clears the saved secrets, and the env
    # secrets are used only with the env destination.
    destination: bool = False


def _same(a: Any, b: Any) -> bool:
    return str(a or "").strip().rstrip("/").lower() == str(b or "").strip().rstrip("/").lower()


class OverlayStore:
    """Env values are defaults; the settings row holds only the overrides."""

    def __init__(self, key: str, fields: Sequence[StoreField]):
        self.key = key
        self.fields = {f.name: f for f in fields}

    def _stored(self, db: Session) -> dict[str, Any]:
        row = db.get(Setting, self.key)
        value = row.value if row is not None and isinstance(row.value, dict) else {}
        return {k: v for k, v in value.items() if k in self.fields}

    def _decode(self, field: StoreField, raw: Any) -> Any:
        if field.secret and raw:
            return secretbox.unseal(raw) or ""
        return raw

    def _moved(self, values: Mapping[str, Any], reference: Mapping[str, Any]) -> bool:
        return any(f.destination and not _same(values.get(n), reference.get(n)) for n, f in self.fields.items())

    def _defaults(self) -> dict[str, Any]:
        return {name: f.default() for name, f in self.fields.items()}

    def _resolve(self, stored: Mapping[str, Any]) -> dict[str, Any]:
        defaults = self._defaults()
        values = {name: self._decode(f, stored[name]) if name in stored else defaults[name]
                  for name, f in self.fields.items()}
        if self._moved(values, defaults):
            for name, f in self.fields.items():
                if f.secret and name not in stored:
                    values[name] = ""   # never pair an env secret with a destination other than the env one
        return values

    def load(self, db: Session) -> dict[str, Any]:
        return self._resolve(self._stored(db))

    def view(self, db: Session) -> dict[str, Any]:
        values = self.load(db)
        return {name: bool(values[name]) if f.secret else values[name] for name, f in self.fields.items()}

    def sources(self, db: Session) -> dict[str, Literal["env", "custom"]]:
        stored = self._stored(db)
        return {name: "custom" if name in stored else "env" for name in self.fields}

    def update(self, db: Session, patch: Mapping[str, Any]) -> dict[str, Any]:
        unknown = set(patch) - set(self.fields)
        if unknown:
            raise SettingsError(f"unknown fields: {', '.join(sorted(unknown))}")
        stored = self._stored(db)
        before = self._resolve(stored)
        secrets: dict[str, Any] = {}
        for name, value in patch.items():
            field = self.fields[name]
            if value is None:
                stored.pop(name, None)
                continue
            if field.validate is not None and value != "":
                value = field.validate(value)
            if field.secret:
                secrets[name] = value   # stored below, once the destination is known
                continue
            if value == field.default():
                stored.pop(name, None)   # same as env: follow env again
                continue
            stored[name] = value
        after = self._resolve(stored)
        if self._moved(after, before):
            for name, f in self.fields.items():
                if f.secret and name not in patch:
                    stored.pop(name, None)   # the saved secret belongs to the old destination: enter it again
        moved_from_env = self._moved(after, self._defaults())
        for name, value in secrets.items():
            if value == self.fields[name].default() and not moved_from_env:
                stored.pop(name, None)
            else:
                stored[name] = secretbox.seal(value) if value else value
        db.merge(Setting(key=self.key, value=stored))
        db.flush()
        return self.view(db)
