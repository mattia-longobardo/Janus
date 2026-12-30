import type { EventItem } from "@/lib/types";

/** Calendar day of an instant in a time zone, as YYYY-MM-DD. */
export function dayKey(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}

export function dayLabel(key: string, timeZone: string, now: Date = new Date()): string {
  const today = dayKey(now.toISOString(), timeZone);
  const yesterday = dayKey(new Date(now.getTime() - 86_400_000).toISOString(), timeZone);
  if (key === today) return "Today";
  if (key === yesterday) return "Yesterday";
  const [y, m, d] = key.split("-").map(Number);
  // Noon UTC of that calendar day: the weekday is right in every zone.
  return new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(
    new Date(Date.UTC(y, m - 1, d, 12)),
  );
}

export type EventDay = { key: string; label: string; events: EventItem[] };

/** Events (newest first) split into days, keeping their order. */
export function groupByDay(events: EventItem[], timeZone: string, now: Date = new Date()): EventDay[] {
  const days: EventDay[] = [];
  for (const event of events) {
    const key = dayKey(event.ts, timeZone);
    if (days.at(-1)?.key !== key) days.push({ key, label: dayLabel(key, timeZone, now), events: [] });
    days.at(-1)!.events.push(event);
  }
  return days;
}

/** Time of day only, in the configured zone and format. */
export function timeOfDay(iso: string, timeZone: string, format: "24h" | "12h"): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hour12: format === "12h" }).format(new Date(iso)).toUpperCase();
}
