import type { Presence } from "@/lib/types";

const HOUR = 3_600_000;
export const PRESENCE_DAYS = 7;

/** "none": an hour that has not come yet, or that the clock change skipped. */
export type Cell = "ok" | "off" | "none";
export type PresenceDay = { date: string; weekday: number; cells: Cell[] };

const seenIn = (periods: Presence["periods"], from: number) =>
  periods.some((p) => Date.parse(p.end) >= from && Date.parse(p.start) < from + HOUR);

/** One row per day in Janus' time zone, today last, with a cell per hour of the clock. */
export function presenceDays(presence: Presence, timeZone: string, days = PRESENCE_DAYS): PresenceDay[] {
  const clock = new Intl.DateTimeFormat("sv-SE", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const local = (at: number) => clock.format(new Date(at)).split(" ") as [string, string];
  const end = Date.parse(presence.end);
  const [today, time] = local(end);
  const [, minute, second] = time.split(":").map(Number);
  const noon = Date.parse(`${today}T12:00:00Z`);
  const rows = new Map<string, Cell[]>();
  for (let i = days - 1; i >= 0; i--) rows.set(new Date(noon - i * 24 * HOUR).toISOString().slice(0, 10), Array<Cell>(24).fill("none"));
  // From the hour that contains `end` back to before the first day; a zone with half hours still starts its hours on :00.
  for (let at = end - (end % 1000) - (minute * 60 + second) * 1000, n = 0; n <= days * 24 + 1; at -= HOUR, n++) {
    const [date, hour] = local(at);
    const cells = rows.get(date);
    const h = Number(hour.slice(0, 2));
    if (cells && cells[h] !== "ok") cells[h] = seenIn(presence.periods, at) ? "ok" : "off";
  }
  return [...rows].map(([date, cells]) => ({ date, weekday: (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7, cells }));
}

/** The last 24 hours, oldest first. */
export function lastDay(presence: Presence): Cell[] {
  const end = Date.parse(presence.end);
  return Array.from({ length: 24 }, (_, i) => (seenIn(presence.periods, end - (24 - i) * HOUR) ? "ok" : "off"));
}

/** Share of the hours the device was seen in, 0-100. */
export function seenPercent(days: readonly PresenceDay[]): number {
  const hours = days.flatMap((d) => d.cells).filter((c) => c !== "none");
  return Math.round((hours.filter((c) => c === "ok").length / Math.max(1, hours.length)) * 100);
}
