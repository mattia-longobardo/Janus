import { deviceIp, ipSortKey } from "@/lib/format";
import { stateOf } from "@/lib/status";
import type { Access, Device } from "@/lib/types";

/** `state`: what the status says, or one of the two special lists. */
export type StateFilter = "all" | "online" | "offline" | "blocked" | "issues" | "out";

export interface DeviceFilter {
  query: string;
  groupId: number | "all";
  access: Access | "all";
  state: StateFilter;
}

/** `query` in any order of name, IP, MAC or vendor; already trimmed and lower case. */
export function matchesDevice(device: Device, query: string): boolean {
  if (!query) return true;
  return [device.name, device.hostname, device.static_ip, device.last_ip, device.mac, device.vendor, device.dhcp_hostname].some(
    (value) => value?.toLowerCase().includes(query),
  );
}

/** Its access hours keep it off the Internet now, or are about to. */
export function isOutOfHours(device: Pick<Device, "hours">): boolean {
  return device.hours != null && !device.hours.in_hours && (device.hours.state === "out" || device.hours.state === "applying");
}

function matchesState(device: Device, state: StateFilter): boolean {
  switch (state) {
    case "all": return true;
    case "online": return stateOf(device) === "ok";
    case "offline": return stateOf(device) === "off";
    case "blocked": return device.access === "blocked";
    case "issues": return device.health !== "ok";
    case "out": return isOutOfHours(device);
  }
}

export function filterDevices(devices: readonly Device[], filter: DeviceFilter): Device[] {
  const query = filter.query.trim().toLowerCase();
  return devices
    .filter((d) => filter.groupId === "all" || d.group_id === filter.groupId)
    .filter((d) => filter.access === "all" || d.access === filter.access)
    .filter((d) => matchesState(d, filter.state) && matchesDevice(d, query))
    .sort((a, b) => ipSortKey(deviceIp(a)) - ipSortKey(deviceIp(b)) || a.name.localeCompare(b.name));
}
