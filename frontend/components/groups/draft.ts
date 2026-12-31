import { ipToInt } from "@/lib/ipplan";
import { isValid, sameSchedule } from "@/lib/schedule";
import type { Access, Group, GuestSettings, Schedule } from "@/lib/types";

/** An optional rule measured in hours, as typed. */
export type HoursRule = { on: boolean; hours: string };

export const MAX_SCAN_HOURS = 720;
export const MAX_GUEST_HOURS = 8760;

export function toRule(hours: number | null, fallback: number): HoursRule {
  return { on: hours !== null, hours: String(hours ?? fallback) };
}
export const ruleValue = (rule: HoursRule): number | null => (rule.on ? Number(rule.hours) : null);
export function badRule(rule: HoursRule, max = Infinity): boolean {
  return rule.on && !(/^\d+$/.test(rule.hours.trim()) && Number(rule.hours) >= 1 && Number(rule.hours) <= max);
}

export interface GroupDraft {
  name: string;
  color: string;
  icon: string;
  range_start: string;
  range_end: string;
  default_access: Access;
  offline: HoursRule;
  scan: HoursRule;
  access_hours: Schedule;
}
export type GroupBody = Omit<Group, "id" | "device_count" | "hours">;

export function groupDraft(group?: Group): GroupDraft {
  return {
    name: group?.name ?? "",
    color: group?.color ?? "#6E7A1E",
    icon: group?.icon ?? "device",
    range_start: group?.range_start ?? "",
    range_end: group?.range_end ?? "",
    default_access: group?.default_access ?? "authorized",
    offline: toRule(group?.offline_alert_hours ?? null, 24),
    scan: { on: group?.scan_enabled ?? false, hours: String(group?.scan_interval_hours ?? 168) },
    access_hours: group?.access_hours ?? null,
  };
}

function body(d: GroupDraft): GroupBody {
  return {
    name: d.name.trim(), color: d.color, icon: d.icon, range_start: d.range_start.trim(), range_end: d.range_end.trim(), default_access: d.default_access,
    offline_alert_hours: ruleValue(d.offline), scan_enabled: d.scan.on, scan_interval_hours: Number(d.scan.hours) || 168, access_hours: d.access_hours,
  };
}

/** What to send: everything for a new group, only what changed for a saved one. */
export function groupChanges(draft: GroupDraft, group?: Group): Partial<GroupBody> {
  const next = body(draft);
  if (!group) return next;
  const before = body(groupDraft(group));
  return Object.fromEntries(Object.entries(next).filter(([k, v]) =>
    k === "access_hours" ? !sameSchedule(v as Schedule, before.access_hours) : v !== before[k as keyof GroupBody],
  )) as Partial<GroupBody>;
}

export function badRange(start: string, end: string): boolean {
  const [a, b] = [ipToInt(start), ipToInt(end)];
  return !(a <= b);
}

export function groupHasProblems(d: GroupDraft): boolean {
  return !d.name.trim() || badRange(d.range_start, d.range_end) || badRule(d.offline) || badRule(d.scan, MAX_SCAN_HOURS) || !isValid(d.access_hours);
}

export interface GuestDraft {
  color: string;
  icon: string;
  start: string;
  end: string;
  auto: HoursRule;
  idle: HoursRule;
  access_hours: Schedule;
}

export type PoolField = "guest_start" | "guest_end";
type Network = Record<PoolField, string>;

export function guestDraft(saved: GuestSettings, network: Network): GuestDraft {
  return {
    color: saved.color, icon: saved.icon, start: network.guest_start, end: network.guest_end,
    auto: toRule(saved.auto_remove_hours, 24), idle: toRule(saved.inactive_remove_hours, 6), access_hours: saved.access_hours ?? null,
  };
}

/** The pool lives in the network settings, the rest in the guests' own: each part is sent only when it changed. */
export function guestChanges(d: GuestDraft, saved: GuestSettings, network: Network): { network: Partial<Network>; settings: Partial<GuestSettings> } {
  const pool: Partial<Network> = {};
  if (d.start.trim() !== network.guest_start) pool.guest_start = d.start.trim();
  if (d.end.trim() !== network.guest_end) pool.guest_end = d.end.trim();
  const settings: Partial<GuestSettings> = {};
  if (ruleValue(d.auto) !== saved.auto_remove_hours) settings.auto_remove_hours = ruleValue(d.auto);
  if (ruleValue(d.idle) !== saved.inactive_remove_hours) settings.inactive_remove_hours = ruleValue(d.idle);
  if (d.color !== saved.color) settings.color = d.color;
  if (d.icon !== saved.icon) settings.icon = d.icon;
  if (!sameSchedule(d.access_hours, saved.access_hours)) settings.access_hours = d.access_hours;
  return { network: pool, settings };
}

export function guestsHaveProblems(d: GuestDraft): boolean {
  return badRule(d.auto, MAX_GUEST_HOURS) || badRule(d.idle, MAX_GUEST_HOURS) || !isValid(d.access_hours);
}
