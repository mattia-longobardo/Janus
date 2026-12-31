import { hasDay } from "@/lib/days";

/** Presets of the "Repeat" menu; any other mask is "chosen days". */
export const REPEATS = [127, 31, 96] as const;
const DAY_MS = 86_400_000;

export function zoneLabel(zone: string, at: Date = new Date()): string {
  try {
    const name = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longOffset" })
      .formatToParts(at)
      .find((part) => part.type === "timeZoneName")?.value;
    const offset = !name || name === "GMT" ? "+00:00" : name.replace("GMT", "");
    return `${zone} (UTC${offset})`;
  } catch {
    return zone;
  }
}

/** Milliseconds the wall clock of `zone` is ahead of UTC at that moment. */
function offsetMs(zone: string, at: number): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" })
      .formatToParts(at).map((x) => [x.type, Number(x.value)]),
  );
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(at / 1000) * 1000;
}

/** Next time a window starts, or null when no day is chosen. The clock of `zone` counts, so DST days are right. */
export function nextRun(mask: number, start: string, zone: string, at: Date = new Date()): Date | null {
  const [h, m] = start.split(":").map(Number);
  const wall = new Date(at.getTime() + offsetMs(zone, at.getTime()));
  const midnight = Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate());
  for (let i = 0; i <= 7; i += 1) {
    const day = midnight + i * DAY_MS;
    if (!hasDay(mask, (new Date(day).getUTCDay() + 6) % 7)) continue;
    const local = day + (h * 60 + m) * 60_000;
    const run = local - offsetMs(zone, local - offsetMs(zone, local));
    if (run > at.getTime()) return new Date(run);
  }
  return null;
}
