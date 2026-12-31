"""Texts of the notifications in each instance language (`general.language`): email and Gotify have no browser to ask."""
from typing import Any

# "pihole" and "pihole_dns" name the services of events recorded before the provider roles existed.
SERVICES = {"dhcp": "DHCP", "dns": "DNS", "pihole": "Pi-hole", "pihole_dns": "Pi-hole DNS", "sentinel": "Scanner"}

TEXTS: dict[str, dict[str, str]] = {
    "en": {
        "unknown": "unknown", "device": "device", "service": "Service", "guests": "Guests",
        "access.authorized": "full network", "access.lan_only": "LAN only",
        "private_mac": "private MAC", "unknown_service": "unknown service",
        "new.title": "New device: {name}",
        "new.quarantined": "No internet access until you approve it.",
        "new.seen": "Detected on the network; quarantine is not active yet.",
        "approved.title": "Approved: {name}", "blocked.title": "Blocked: {name}",
        "offline.title": "Offline: {name}", "offline.body": "Not seen for more than {hours} h (last seen {last})",
        "conflict.title": "{claimant} is trying to take {ip}",
        "conflict.reserved": "{claimant} is trying to take {ip}, which is assigned to {owner}.",
        "conflict.used": "{claimant} is trying to take {ip}, which is already used by {owner}.",
        "conflict.many": "IP conflict on {ip}", "conflict.claimed": "Claimed by {macs}",
        "mismatch.title": "{name} is using {ip}", "mismatch.body": "Its reserved address is {ip}",
        "mac.title": "{name} changed its MAC",
        "mac.body": "It looks like {previous}. Set a fixed private address for the home Wi-Fi on the device.",
        "down.title": "{service} unreachable", "up.title": "{service} reachable again", "up.body": "Down since {since}",
        "port.title": "New open port on {name}",
        "risk.title": "Risky service on {name}", "risk.titles": "Risky services on {name}",
        "guest.expires": "expires {at}", "guest.forever": "no expiry",
        "guest.added": "Guest added", "guest.added_body": "Guest {name} added ({expiry})",
        "guest.expired": "Guest expired", "guest.expired_body": "Guest {name} expired and was removed",
        "guest.removed": "Guest removed", "guest.removed_body": "Guest {name} removed",
        "hours.started.title": "{group}: access hours started", "hours.started.body": "Internet is back.",
        "hours.started.until": "On until {at}.",
        "hours.ended.title": "{group}: access hours ended", "hours.ended.body": "Internet is suspended, the LAN stays.",
        "hours.ended.until": "Back {at}.",
        "test.title": "Janus test notification", "test.body": "If you can read this, the channel works.",
    },
    "it": {
        "unknown": "sconosciuto", "device": "dispositivo", "service": "Servizio", "guests": "Ospiti",
        "access.authorized": "Internet e LAN", "access.lan_only": "solo LAN",
        "private_mac": "MAC privato", "unknown_service": "servizio sconosciuto",
        "new.title": "Nuovo dispositivo: {name}",
        "new.quarantined": "Niente Internet finché non lo approvi.",
        "new.seen": "Visto sulla rete; la quarantena non è ancora attiva.",
        "approved.title": "Approvato: {name}", "blocked.title": "Bloccato: {name}",
        "offline.title": "Offline: {name}", "offline.body": "Non si vede da più di {hours} h (ultima volta {last})",
        "conflict.title": "{claimant} prova a usare {ip}",
        "conflict.reserved": "{claimant} prova a usare {ip}, assegnato a {owner}.",
        "conflict.used": "{claimant} prova a usare {ip}, già usato da {owner}.",
        "conflict.many": "Conflitto IP su {ip}", "conflict.claimed": "Usato da {macs}",
        "mismatch.title": "{name} usa {ip}", "mismatch.body": "Il suo indirizzo riservato è {ip}",
        "mac.title": "{name} ha cambiato MAC",
        "mac.body": "Sembra {previous}. Sul dispositivo imposta un indirizzo privato fisso per il Wi-Fi di casa.",
        "down.title": "{service} non raggiungibile", "up.title": "{service} di nuovo raggiungibile",
        "up.body": "Non rispondeva dal {since}",
        "port.title": "Nuova porta aperta su {name}",
        "risk.title": "Servizio a rischio su {name}", "risk.titles": "Servizi a rischio su {name}",
        "guest.expires": "scade {at}", "guest.forever": "senza scadenza",
        "guest.added": "Ospite aggiunto", "guest.added_body": "Ospite {name} aggiunto ({expiry})",
        "guest.expired": "Ospite scaduto", "guest.expired_body": "L'ospite {name} è scaduto ed è stato rimosso",
        "guest.removed": "Ospite rimosso", "guest.removed_body": "Ospite {name} rimosso",
        "hours.started.title": "{group}: orario di accesso iniziato", "hours.started.body": "Internet è di nuovo attivo.",
        "hours.started.until": "Fino al {at}.",
        "hours.ended.title": "{group}: orario di accesso finito",
        "hours.ended.body": "Internet è sospeso, la LAN resta.", "hours.ended.until": "Torna il {at}.",
        "test.title": "Notifica di prova di Janus", "test.body": "Se la leggi, il canale funziona.",
    },
}


REASONS_IT = {
    "Telnet sends passwords in clear text": "Telnet invia le password in chiaro",
    "Legacy r-services allow password-less remote login": "I vecchi servizi r* permettono l'accesso remoto senza password",
    "FTP sends passwords in clear text": "FTP invia le password in chiaro",
    "VNC remote desktop is reachable on the LAN": "Il desktop remoto VNC è raggiungibile dalla LAN",
    "Windows Remote Desktop is reachable on the LAN": "Desktop remoto di Windows è raggiungibile dalla LAN",
    "A database port is reachable on the LAN": "La porta di un database è raggiungibile dalla LAN",
    "UPnP control port is reachable: devices can change router settings":
        "La porta di controllo UPnP è raggiungibile: i dispositivi possono cambiare le impostazioni del router",
}


class Texts:
    def __init__(self, language: str) -> None:
        self.texts = TEXTS.get(language, TEXTS["en"])
        self.language = language

    def __call__(self, key: str, **values: Any) -> str:
        return self.texts[key].format(**values)

    def service(self, key: str) -> str:
        return SERVICES.get(key) or self("service")

    def access(self, key: str) -> str:
        return self.texts.get(f"access.{key}", key)

    def reason(self, reason: str | None) -> str:
        """Port risks are stored in English with the scan (intel/nmap.py)."""
        return REASONS_IT.get(reason or "", str(reason)) if self.language == "it" else str(reason)
