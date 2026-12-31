import type { Device } from "@/lib/types";

/** The four states of the design: a square and a word, never colour alone. "down" is a blocked device. */
export type State = "ok" | "off" | "down" | "wait";

export function stateOf(device: Pick<Device, "access" | "online">): State {
  if (device.access === "blocked") return "down";
  if (device.access === "pending") return "wait";
  return device.online ? "ok" : "off";
}
