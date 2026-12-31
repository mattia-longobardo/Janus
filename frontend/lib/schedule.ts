import type { Schedule, Slot } from "@/lib/types";

/** Access hours as the editor needs them. Same meaning as backend/app/schedules.py: `to` not after `from` ends the next
 * day and the slot belongs to the day it starts; equal times mean 24 hours. */
export const MAX_SLOTS = 6;
const DAY = 1440;

export function minutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

export const isWholeDay = (slot: Slot) => slot.from === slot.to;
export const isOvernight = (slot: Slot) => !isWholeDay(slot) && minutes(slot.to) < minutes(slot.from);

/** When the Internet is on, per day (Monday first), in minutes, cut at midnight. */
export function perDay(schedule: Schedule): [start: number, end: number][][] {
  const days: [number, number][][] = Array.from({ length: 7 }, () => (schedule ? [] : [[0, DAY]]));
  for (const slot of schedule ?? []) {
    const [a, b] = [minutes(slot.from), minutes(slot.to)];
    for (const d of slot.days) {
      if (b > a) days[d].push([a, b]);
      else {
        days[d].push([a, DAY]);
        if (b) days[(d + 1) % 7].push([0, b]);
      }
    }
  }
  return days;
}

export type DaysText = { every: string; none: string; names: readonly string[] };

/** "every day", "Mon–Fri", "Sun–Thu" (a run can cross Sunday), "Mon, Wed". */
export function daysLabel(days: readonly number[], text: DaysText): string {
  const list = [...new Set(days)].sort((a, b) => a - b);
  if (list.length === 7) return text.every;
  if (!list.length) return text.none;
  const starts = list.filter((d) => !list.includes((d + 6) % 7));
  if (list.length > 2 && starts.length === 1) return `${text.names[starts[0]]}–${text.names[(starts[0] + list.length - 1) % 7]}`;
  return list.map((d) => text.names[d]).join(", ");
}

export function toggleDay(days: readonly number[], day: number): number[] {
  return days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort((a, b) => a - b);
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** What is missing in a slot, or null when it can be saved. */
export function slotProblem(slot: Slot): "days" | "times" | null {
  if (!slot.days.length) return "days";
  return HHMM.test(slot.from) && HHMM.test(slot.to) ? null : "times";
}

export function isValid(schedule: Schedule): boolean {
  return schedule === null || (schedule.length > 0 && schedule.length <= MAX_SLOTS && schedule.every((s) => slotProblem(s) === null));
}

/** Same hours, whatever the order the days were pressed in. */
export function sameSchedule(a: Schedule | undefined, b: Schedule | undefined): boolean {
  const key = (s: Schedule | undefined) => JSON.stringify(s?.map((x) => [[...x.days].sort(), x.from, x.to]) ?? null);
  return key(a) === key(b);
}

/** Weekday (Monday = 0) and minute of the day in a time zone. */
export function nowIn(timeZone: string, now: Date = new Date()): { day: number; minute: number } {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return { day: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(get("weekday")), minute: Number(get("hour")) * 60 + Number(get("minute")) };
}
