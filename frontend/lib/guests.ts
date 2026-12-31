import type { Format } from "@/lib/format";
import type { Key, T } from "@/lib/i18n";
import type { ExpiryInput, Guest, GuestRules } from "@/lib/types";

export const PRESETS: { key: Key; hours: number }[] = [
  { key: "guests.preset.2h", hours: 2 },
  { key: "guests.preset.1d", hours: 24 },
  { key: "guests.preset.3d", hours: 72 },
  { key: "guests.preset.1w", hours: 168 },
];

const HOUR = 3_600_000;

// YYYY-MM-DD of today in the given zone: the earliest date a guest can expire on.
export function todayIn(timeZone: string, now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** When a guest leaves: "in 3 h", then the day and time. "expired" means the worker has not removed it yet. */
export function describeExpiry(guest: Pick<Guest, "effective_expires_at">, now: number, t: T, format: Pick<Format, "when">): string {
  if (!guest.effective_expires_at) return t("guests.expiry.never");
  const left = Date.parse(guest.effective_expires_at) - now;
  if (left <= 0) return t("guests.expiry.expired");
  if (left < HOUR) return t("guests.expiry.minutes", { n: Math.max(1, Math.round(left / 60_000)) });
  if (left < 24 * HOUR) return t("guests.expiry.hours", { n: Math.round(left / HOUR) });
  return format.when(guest.effective_expires_at, now);
}

/** Less than a day left. */
export function expiresSoon(guest: Pick<Guest, "effective_expires_at">, now: number): boolean {
  return guest.effective_expires_at !== null && Date.parse(guest.effective_expires_at) - now < 24 * HOUR;
}

export function sortGuests(gs: readonly Guest[]): Guest[] {
  const key = (g: Guest) => (g.effective_expires_at ? Date.parse(g.effective_expires_at) : Number.POSITIVE_INFINITY);
  return [...gs].sort((a, b) => key(a) - key(b) || a.name.localeCompare(b.name));
}

// Short summary of the general rules, e.g. "24 h / 6 h idle"; null when both are off.
export function describeRules(rules: GuestRules | undefined, t: T): string | null {
  if (!rules) return null;
  const parts = [
    rules.auto_remove_hours !== null && t("guests.rule.total", { n: rules.auto_remove_hours }),
    rules.inactive_remove_hours !== null && t("guests.rule.idle", { n: rules.inactive_remove_hours }),
  ].filter(Boolean);
  return parts.length ? parts.join(" / ") : null;
}

// A new guest has no expiry to clear: "Never" / "General rule" simply sends none.
export function newGuestExpiry(input: ExpiryInput): Exclude<ExpiryInput, { clear_expiry: true }> {
  return "clear_expiry" in input ? {} : input;
}

/** The expiry moved forward by some hours, counted from now when there is none or it is over. */
export function extendedExpiry(guest: Pick<Guest, "effective_expires_at">, hours: number, now: number): { expires_at: string } {
  const from = Math.max(now, guest.effective_expires_at ? Date.parse(guest.effective_expires_at) : now);
  return { expires_at: new Date(from + hours * HOUR).toISOString() };
}
