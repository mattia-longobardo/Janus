// Which 3D model stands for a device. Pure (no three.js) so it is tested and bundled outside the 3D chunk.
import type { Device, Group } from "@/lib/types";

export const KINDS = [
  "switch", "router", "server", "nas", "sbc", "laptop", "phone", "tablet", "tv", "cast",
  "soundbar", "plug", "thermostat", "camera", "doorbell", "vacuum", "bulb", "unknown",
] as const;
export type Kind = (typeof KINDS)[number];

// Order matters: "apple tv" is a cast device before it is a TV, "doorbell camera" a doorbell before a camera.
const BY_NAME: [RegExp, Kind][] = [
  [/\b(switch|sw\d*)\b/, "switch"],
  [/\b(router|gateway|gw|ap|access point|wifi|wi fi|unifi|mesh|modem|fritz)\b/, "router"],
  [/\b(nas|synology|qnap|diskstation)\b/, "nas"],
  [/\b(server|srv|nuc|proxmox|homeserver|esxi)\b/, "server"],
  [/\b(pi|rpi|pihole|raspberry|raspi|sbc)\b/, "sbc"],
  [/\b(chromecast|cast|firestick|fire stick|apple tv|appletv|roku|shield)\b/, "cast"],
  [/\b(laptop|macbook|notebook|thinkpad|desktop|pc|workstation|imac)\b/, "laptop"],
  [/\b(tablet|ipad|kindle)\b/, "tablet"],
  [/\b(phone|iphone|pixel|galaxy|android|smartphone|oneplus|xiaomi)\b/, "phone"],
  [/\b(tv|television|bravia|oled|webos)\b/, "tv"],
  [/\b(soundbar|sonos|speaker|echo|homepod|alexa)\b/, "soundbar"],
  [/\b(plug|socket|shelly|outlet|meter)\b/, "plug"],
  [/\b(thermostat|nest|tado|knob|thermo|climate|hvac)\b/, "thermostat"],
  [/\b(doorbell|bell|intercom|ring)\b/, "doorbell"],
  [/\b(camera|cam|ipcam|webcam|nvr)\b/, "camera"],
  [/\b(vacuum|roomba|roborock|robot|robo)\b/, "vacuum"],
  [/\b(bulb|lamp|light|hue|led)\b/, "bulb"],
];

const BY_ICON: Record<string, Kind> = {
  router: "router", wifi: "router", server: "server", tv: "tv", phone: "phone", zap: "plug",
  home: "thermostat", activity: "camera", device: "laptop", printer: "unknown",
};

const words = (text: string | null | undefined) => ` ${(text ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;

export function kindOf(device: Pick<Device, "name" | "hostname" | "dhcp_hostname" | "vendor" | "group_id">, groups: Pick<Group, "id" | "icon">[]): Kind {
  for (const text of [device.name, device.dhcp_hostname, device.hostname]) {
    const w = words(text);
    for (const [re, kind] of BY_NAME) if (re.test(w)) return kind;
  }
  const icon = groups.find((g) => g.id === device.group_id)?.icon;
  return (icon && BY_ICON[icon]) || "unknown";
}
