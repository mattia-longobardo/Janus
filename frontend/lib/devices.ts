"use client";

import { useCallback, useMemo } from "react";

import { useFeatures } from "@/lib/features";
import { useT } from "@/lib/i18n";
import { deviceLook, guestLook, type Look } from "@/lib/look";
import type { Device, Group } from "@/lib/types";
import { useResource } from "@/lib/use-resource";

const NO_DEVICES: Device[] = [];
const NO_GROUPS: Group[] = [];

export function useGroups(initial?: Group[]) {
  const res = useResource<Group[]>("/groups", { refreshMs: 60_000, initial });
  return { ...res, groups: res.data ?? NO_GROUPS };
}

/** Every device and group, with how each device looks and the name of its group in the UI language. `initial`: what the server already read. */
export function useDevices(initial?: { devices?: Device[]; groups?: Group[] }) {
  const t = useT();
  const { features } = useFeatures();
  const res = useResource<Device[]>("/devices", { refreshMs: 15_000, initial: initial?.devices });
  const { groups, data: groupData } = useGroups(initial?.groups);
  const guest = useMemo(() => guestLook(features), [features]);
  const look = useCallback((device: Device): Look => deviceLook(device, groups, guest), [groups, guest]);
  const groupName = useCallback(
    (device: Pick<Device, "access" | "group_id">): string => {
      if (device.access === "guest") return t("common.guests");
      if (device.access === "pending") return t("common.access.pending");
      return groups.find((g) => g.id === device.group_id)?.name ?? t("common.infrastructure");
    },
    [groups, t],
  );
  return { ...res, devices: res.data ?? NO_DEVICES, groups, groupsLoaded: groupData !== undefined, look, groupName };
}

/** "192.168.1.10–19" when both ends share the /24, else both addresses. */
export function rangeText(group: Pick<Group, "range_start" | "range_end">): string {
  const cut = group.range_start.lastIndexOf(".") + 1;
  const same = group.range_end.startsWith(group.range_start.slice(0, cut)) && group.range_end.lastIndexOf(".") + 1 === cut;
  return `${group.range_start}–${same ? group.range_end.slice(cut) : group.range_end}`;
}
