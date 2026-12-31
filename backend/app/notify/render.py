from dataclasses import dataclass
from datetime import datetime
from zoneinfo import ZoneInfo

from app.models import Event
from app.notify.catalog import CATALOG
from app.notify.texts import Texts


@dataclass(frozen=True)
class Message:
    title: str
    body: str
    priority: int
    url: str | None = None


def _local(value: str | None, tz: ZoneInfo, t: Texts) -> str:
    if not value:
        return t("unknown")
    return datetime.fromisoformat(value).astimezone(tz).strftime("%d/%m %H:%M")


def render(event: Event, device_name: str | None, *, base_url: str, tz: ZoneInfo, quarantine_active: bool,
           language: str = "en") -> Message:
    t = Texts(language)
    p = event.payload or {}
    priority = CATALOG[event.type].priority
    name = device_name or p.get("name") or event.mac or t("device")
    url = f"{base_url}/devices/{p['device_id']}" if p.get("device_id") else base_url
    service = t.service(p.get("service", ""))
    if p.get("provider"):
        service = f"{p['provider']} {service}"
    kind = event.type

    if kind == "device.new":
        bits = [f"MAC {event.mac}", f"IP {p.get('ip') or '—'}"]
        if p.get("private_mac"):
            bits.append(t("private_mac"))
        tail = t("new.quarantined") if quarantine_active else t("new.seen")
        return Message(t("new.title", name=name), " · ".join(bits) + "\n" + tail, priority, url)
    if kind == "device.approved":
        access = t.access(p.get("access", ""))
        return Message(t("approved.title", name=name), f"{p.get('ip') or '—'} · {access}", priority, url)
    if kind == "device.blocked":
        return Message(t("blocked.title", name=name), f"MAC {event.mac}", priority, url)
    if kind == "device.offline":
        return Message(t("offline.title", name=name),
                       t("offline.body", hours=p.get("hours"), last=_local(p.get("last_seen"), tz, t)), priority, url)
    if kind == "ip.conflict":
        claimant, owner = p.get("claimant"), p.get("owner")
        if claimant and owner:
            return Message(
                t("conflict.title", claimant=claimant["name"], ip=p.get("ip")),
                t("conflict.reserved" if p.get("reserved") else "conflict.used", ip=p.get("ip"),
                  claimant=f"{claimant['name']} ({claimant['mac']})", owner=f"{owner['name']} ({owner['mac']})"),
                priority,
                f"{base_url}/devices/{claimant['device_id']}",
            )
        return Message(t("conflict.many", ip=p.get("ip")), t("conflict.claimed", macs=", ".join(p.get("macs", []))),
                       priority, base_url)
    if kind == "device.ip_mismatch":
        return Message(t("mismatch.title", name=name, ip=p.get("ip")), t("mismatch.body", ip=p.get("expected")), priority, url)
    if kind == "device.private_mac":
        return Message(
            t("mac.title", name=name),
            t("mac.body", previous=f"{p.get('previous_name')} ({p.get('previous_mac')})"),
            priority, url,
        )
    if kind == "infra.down":
        return Message(t("down.title", service=service), str(p.get("error", "")), priority, base_url)
    if kind == "infra.up":
        return Message(t("up.title", service=service), t("up.body", since=_local(p.get("down_since"), tz, t)), priority, base_url)
    if kind == "security.new_port":
        detail = " ".join(part for part in (p.get("service"), p.get("version")) if part) or t("unknown_service")
        return Message(t("port.title", name=name), f"{p.get('port')}/{p.get('proto')} {detail}", priority, url)
    if kind == "security.risky_service" and p.get("ports"):
        ports = p["ports"]
        lines = [f"{item['port']}/{item['proto']} {item.get('service') or t('unknown')}: {t.reason(item['reason'])}"
                 for item in ports]
        title = t("risk.title" if len(ports) == 1 else "risk.titles", name=name)
        return Message(title, "\n".join(lines), priority, url)
    if kind == "security.risky_service":
        return Message(t("risk.title", name=name), f"{p.get('port')}/{p.get('proto')} {p.get('service') or t('unknown')}: "
                       f"{t.reason(p.get('reason'))}", priority, url)
    if kind == "guest.added":
        expiry = t("guest.expires", at=_local(p["expires_at"], tz, t)) if p.get("expires_at") else t("guest.forever")
        return Message(t("guest.added"), t("guest.added_body", name=name, expiry=expiry), priority, f"{base_url}/guests")
    if kind == "guest.expired":
        return Message(t("guest.expired"), t("guest.expired_body", name=name), priority, f"{base_url}/guests")
    if kind == "guest.removed":
        return Message(t("guest.removed"), t("guest.removed_body", name=name), priority, f"{base_url}/guests")
    if kind in ("hours.started", "hours.ended"):
        group = t("guests") if p.get("guests") else p.get("group") or "—"
        body = t(f"{kind}.body")
        if p.get("until"):
            body += " " + t(f"{kind}.until", at=_local(p["until"], tz, t))
        return Message(t(f"{kind}.title", group=group), body, priority, f"{base_url}/groups")
    return Message(t("test.title"), t("test.body"), priority, base_url)
