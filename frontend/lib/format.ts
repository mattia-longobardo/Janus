import { LOCALE, type Lang } from "@/lib/i18n/core";
import type { T } from "@/lib/i18n";
import { hasDay } from "@/lib/days";

/** Dates, numbers and days in the UI language, in Janus' time zone. Get one with useFormat(). */
export interface Format {
  number: (value: number, options?: Intl.NumberFormatOptions) => string;
  time: (iso: string | number | Date) => string;
  date: (iso: string | number | Date) => string;
  dateTime: (iso: string | number | Date | null | undefined) => string;
  /** "today at 22:30", "tomorrow at 08:00", "Fri at 08:00", "12 Mar at 08:00". */
  when: (iso: string | number | Date, now?: number) => string;
  /** Heading of a day: "Today", "Yesterday", "27 Dec". */
  day: (iso: string | number | Date, now?: number) => string;
  ago: (iso: string | null | undefined, now?: number) => string;
  /** Weekday names, Monday first. */
  days: (width: "narrow" | "short" | "long") => string[];
  daysMask: (mask: number) => string;
}

const MONDAY = Date.UTC(2024, 0, 1);
const DAY_MS = 86_400_000;

export function dayNames(lang: Lang, width: "narrow" | "short" | "long"): string[] {
  const names = new Intl.DateTimeFormat(LOCALE[lang], { weekday: width, timeZone: "UTC" });
  return Array.from({ length: 7 }, (_, i) => names.format(MONDAY + i * DAY_MS));
}

export function makeFormat(lang: Lang, t: T, timeZone: string, timeFormat: "24h" | "12h"): Format {
  const locale = LOCALE[lang];
  const clock = { hour: "2-digit", minute: "2-digit", hour12: timeFormat === "12h", timeZone } as const;
  const time = new Intl.DateTimeFormat(locale, clock);
  const date = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone });
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone });
  const isoDay = new Intl.DateTimeFormat("sv-SE", { timeZone });
  const relativeDay = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const dayDiff = (a: Date, b: number) =>
    Math.round((Date.parse(isoDay.format(a)) - Date.parse(isoDay.format(b))) / DAY_MS);

  return {
    number: (value, options) => new Intl.NumberFormat(locale, options).format(value),
    time: (iso) => time.format(new Date(iso)),
    date: (iso) => date.format(new Date(iso)),
    dateTime: (iso) => (iso ? `${date.format(new Date(iso))} ${time.format(new Date(iso))}` : "—"),
    when: (iso, now = Date.now()) => {
      const at = new Date(iso);
      const diff = dayDiff(at, now);
      const day = Math.abs(diff) <= 1 ? relativeDay.format(diff, "day") : diff > 0 && diff < 7 ? weekday.format(at) : date.format(at);
      return t("common.dayAt", { day, time: time.format(at) });
    },
    day: (iso, now = Date.now()) => {
      const at = new Date(iso);
      const diff = dayDiff(at, now);
      const name = Math.abs(diff) <= 1 ? relativeDay.format(diff, "day") : date.format(at);
      return name.charAt(0).toUpperCase() + name.slice(1);
    },
    ago: (iso, now = Date.now()) => {
      if (!iso) return t("common.ago.never");
      const seconds = Math.max(0, (now - Date.parse(iso)) / 1000);
      if (seconds < 5) return t("common.ago.now");
      if (seconds < 90) return t("common.ago.seconds", { n: Math.round(seconds) });
      if (seconds < 3600) return t("common.ago.minutes", { n: Math.round(seconds / 60) });
      if (seconds < 172_800) return t("common.ago.hours", { n: Math.round(seconds / 3600) });
      return t("common.ago.days", { n: Math.round(seconds / 86_400) });
    },
    days: (width) => dayNames(lang, width),
    daysMask: (mask) => {
      if (mask === 127) return t("common.days.every");
      if (mask === 31) return t("common.days.weekdays");
      if (mask === 96) return t("common.days.weekends");
      return dayNames(lang, "short").filter((_, i) => hasDay(mask, i)).join(", ") || t("common.never");
    },
  };
}

export function ipSortKey(ip: string | null | undefined): number {
  if (!ip) return Number.MAX_SAFE_INTEGER;
  return ip.split(".").reduce((acc, part) => acc * 256 + (Number(part) || 0), 0);
}

export function deviceIp(device: { static_ip: string | null; last_ip: string | null }): string | null {
  return device.static_ip ?? device.last_ip;
}
