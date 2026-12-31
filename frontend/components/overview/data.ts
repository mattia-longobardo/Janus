"use client";

import { useMemo } from "react";

import { hasProblem } from "@/components/board/board";
import { useSettings } from "@/lib/settings-context";
import { stateOf } from "@/lib/status";
import type { Device, EventItem, Presence } from "@/lib/types";
import { useResource } from "@/lib/use-resource";

const SEVERITY = { critical: 0, warning: 1, ok: 2 } as const;

/** What needs a person: requests first come first served, then devices with an issue, the worst first. */
export function toHandle(devices: readonly Device[]): { pending: Device[]; problems: Device[] } {
  return {
    pending: devices.filter((d) => d.access === "pending").sort((a, b) => (a.first_seen ?? "").localeCompare(b.first_seen ?? "")),
    problems: devices.filter((d) => d.access !== "pending" && d.health !== "ok").sort((a, b) => SEVERITY[a.health] - SEVERITY[b.health]),
  };
}

export function countStates(devices: readonly Device[]) {
  const n = { ok: 0, off: 0, down: 0, wait: 0 };
  for (const d of devices) n[stateOf(d)] += 1;
  return n;
}

/** Events since midnight in Janus' time zone, newest first. */
export function useToday(limit: number): EventItem[] | undefined {
  const { settings } = useSettings();
  const { data } = useResource<EventItem[]>("/events?limit=60", { refreshMs: 30_000 });
  return useMemo(() => {
    const day = new Intl.DateTimeFormat("sv-SE", { timeZone: settings.timezone });
    const today = day.format(new Date());
    return data?.filter((e) => day.format(new Date(e.ts)) === today).slice(0, limit);
  }, [data, settings.timezone, limit]);
}

/** One flag per hour, oldest first: was the device seen in it? */
export function presenceHours(presence: Presence, hours: number): boolean[] {
  const end = Date.parse(presence.end);
  const periods = presence.periods.map((p) => [Date.parse(p.start), Date.parse(p.end)]);
  return Array.from({ length: hours }, (_, i) => {
    const from = end - (hours - i) * 3_600_000;
    return periods.some(([a, b]) => a < from + 3_600_000 && b >= from);
  });
}

export { hasProblem };
