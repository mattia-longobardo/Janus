import { isGroupIcon, type GroupIconKey } from "@/components/icons";
import type { Device, Features, Group } from "@/lib/types";

/** Icon and saved colour of a device or a group; colorProps() turns the colour into --gc. `color` null: no group. */
export type Look = { icon: GroupIconKey; color: string | null };

export const GUEST_COLOR = "#9A7240";
export const GUEST_ICON: GroupIconKey = "guest";
const HEX = /^#[0-9a-f]{6}$/i;

export function guestLook(features: Features | null | undefined): Look {
  const { color, icon } = features?.guests ?? {};
  return { icon: isGroupIcon(icon) ? icon : GUEST_ICON, color: color && HEX.test(color) ? color : GUEST_COLOR };
}

export function groupLook(group: Pick<Group, "icon" | "color">): Look {
  return { icon: isGroupIcon(group.icon) ? group.icon : "device", color: group.color };
}

export function deviceLook(device: Pick<Device, "access" | "group_id">, groups: readonly Group[], guest: Look = guestLook(null)): Look {
  if (device.access === "guest") return guest;
  const group = groups.find((g) => g.id === device.group_id);
  return group ? groupLook(group) : { icon: device.access === "pending" ? "device" : "router", color: null };
}
