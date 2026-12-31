"use client";

import { useMemo } from "react";

import { useDevices } from "@/lib/devices";
import { useFeatures } from "@/lib/features";
import { useT, type T } from "@/lib/i18n";
import { guestPool, occupancy, rangeUsage } from "@/lib/ipplan";
import { guestLook } from "@/lib/look";
import { hasCapability } from "@/lib/provider-status";
import { useSettings } from "@/lib/settings-context";
import type { Device, Group, GuestSettings } from "@/lib/types";
import { useResource } from "@/lib/use-resource";

const NONE: Device[] = [];

/** Everything both layouts of the groups page show. */
export function useGroupsPage() {
  const { settings } = useSettings();
  const { features } = useFeatures();
  const { devices, groups, groupsLoaded } = useDevices();
  const groupsRes = useResource<Group[]>("/groups");
  const guestsOn = Boolean(features?.guests?.enabled);
  const guests = useResource<Device[]>(guestsOn ? "/devices?access=guest" : null).data ?? NONE;
  const guestSettings = useResource<GuestSettings>(guestsOn ? "/guests/settings" : null, { refreshMs: 60_000 });
  const pool = guestPool(settings.network);
  const taken = useMemo(() => occupancy([...devices, ...guests]), [devices, guests]);
  const list = groupsRes.data ?? groups;

  const online = (of: readonly Device[]) => of.filter((d) => d.online && d.access !== "blocked").length;
  return {
    loaded: groupsRes.data !== undefined || groupsLoaded,
    error: groupsRes.error,
    reload: groupsRes.reload,
    groups: list,
    provider: features?.providers?.dhcp?.label,
    onlineIn: (group: Group) => online(devices.filter((d) => d.group_id === group.id)),
    usage: (start: string, end: string) => rangeUsage(start, end, taken),
    guests: guestsOn ? { list: guests, online: online(guests), look: guestLook(features), pool, settings: guestSettings.data, error: guestSettings.error, reload: guestSettings.reload } : null,
    quarantine: hasCapability(features, "dhcp", "quarantine") ? { start: settings.network.quarantine_start, end: settings.network.quarantine_end } : null,
    notApplied: [...list.map((g) => g.hours), guestSettings.data?.hours].filter((h) => h?.state === "unsupported").length,
    scansOff: list.length > 0 && list.every((g) => !g.scan_enabled),
  };
}

export type GroupsData = ReturnType<typeof useGroupsPage>;
export type GuestsData = NonNullable<GroupsData["guests"]>;

export function scanText(hours: number, t: T): string {
  if (hours === 24) return t("groups.daily");
  if (hours === 168) return t("groups.weekly");
  return hours % 24 === 0 ? t("groups.everyDays", { n: hours / 24 }) : t("groups.everyHours", { n: hours });
}

export function useRuleText() {
  const t = useT();
  return {
    offline: (g: Group) => (g.offline_alert_hours ? t("groups.after", { n: g.offline_alert_hours }) : t("groups.off")),
    scan: (g: Group) => (g.scan_enabled ? scanText(g.scan_interval_hours, t) : t("groups.off")),
    removal: (hours: number | null) => (hours === null ? t("groups.never") : t("groups.after", { n: hours })),
  };
}
