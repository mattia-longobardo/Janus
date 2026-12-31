import logging
from collections.abc import Callable
from typing import Any

from sqlalchemy.orm import Session

from app import guests
from app.models import Setting
from app.netconfig import load_netconfig
from app.notify.config import channel_ready
from app.providers import runtime
from app.providers.base import Policy, Role
from app.providers.config import load_role
from app.providers.runtime import providers_feature
from app.syncmode import load_sync_mode

log = logging.getLogger(__name__)


def guests_feature(db: Session) -> dict[str, Any]:
    """Guests work with a DHCP provider that supports them, or with none (Janus only keeps the list). Without a
    pool Pi-hole guests get the router but an address from the quarantine range: the page warns when `pool` is false.
    `pool_error` is why the provider does not have the guest range (provider.<kind>.guest_range_error), or null.
    color/icon are the guests' look, so every page draws them without its own request."""
    look = guests.look(db)
    dhcp = load_role(db, Role.DHCP)
    error = db.get(Setting, f"provider.{dhcp.spec.kind}.guest_range_error") if dhcp is not None else None
    return {
        "enabled": Policy.GUEST in runtime.policies(db) or dhcp is None,
        "pool": bool(load_netconfig(db).guest_pool()),
        "pool_error": error.value if error is not None else None,
        "color": look["color"],
        "icon": look["icon"],
    }


def hours_feature(db: Session) -> dict[str, Any]:
    """Can the DHCP provider apply access hours (to groups, to guests), and how long its leases are: a device takes
    a change at its next renewal, up to half a lease later. `lease_s` is null when unknown or infinite."""
    supported = runtime.policies(db)
    return {
        "groups": Policy.LAN_ONLY in supported,
        "guests": Policy.GUEST_LAN_ONLY in supported,
        "lease_s": runtime.lease_seconds(db),
        "dry_run": load_sync_mode(db) != "apply",
    }


# One entry per optional area of the web app; the frontend hides what is off.
FEATURE_PROVIDERS: dict[str, Callable[[Session], dict[str, Any]]] = {
    "notify": channel_ready,
    "providers": providers_feature,
    "guests": guests_feature,
    "hours": hours_feature,
}


def collect(db: Session) -> dict[str, dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    for name, provider in FEATURE_PROVIDERS.items():
        try:
            out[name] = provider(db)
        except Exception:
            log.exception("feature provider %s failed", name)
            db.rollback()   # a failed query must not poison the session for the next provider
            out[name] = {}
    return out
