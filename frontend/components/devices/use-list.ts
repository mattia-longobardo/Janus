"use client";

import { useMemo, useState } from "react";

import { applyFilter, useListFilter } from "@/components/devices/use-filter";
import { useDevices } from "@/lib/devices";
import { useDeviceActions } from "@/lib/device-actions";
import type { Device } from "@/lib/types";

/** What both layouts of the list need: the devices, the filters in the address, the selection and its bulk actions. */
export function useDeviceList() {
  const all = useDevices();
  const list = useListFilter();
  const actions = useDeviceActions();
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const shown = useMemo(() => applyFilter(all.devices, list.filter), [all.devices, list.filter]);
  // Only what is on screen: a filter must not hide something about to be deleted.
  const selected = shown.filter((d) => picked.has(d.id));

  const toggle = (id: string) => setPicked((now) => {
    const next = new Set(now);
    if (!next.delete(id)) next.add(id);
    return next;
  });
  const then = async (work: Promise<boolean>) => { if (await work) setPicked(new Set()); };
  const exportHref = () => {
    const params = new URLSearchParams();
    if (typeof list.filter.g === "number") params.set("group_id", String(list.filter.g));
    if (list.filter.a !== "all") params.set("access", list.filter.a);
    return `/api/devices/export.xlsx${params.size ? `?${params}` : ""}`;
  };

  return {
    ...all, ...list, actions, shown, selected, toggle,
    select: (devices: readonly Device[]) => setPicked(new Set(devices.map((d) => d.id))),
    /** A device waiting for approval gets its group when it is approved, not by a move. */
    canMove: selected.length > 0 && selected.every((d) => d.access !== "pending"),
    blockable: selected.filter((d) => d.access !== "blocked"),
    then, exportHref: exportHref(),
  };
}
export type DeviceList = ReturnType<typeof useDeviceList>;
