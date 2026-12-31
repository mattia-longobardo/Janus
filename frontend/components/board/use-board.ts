"use client";

import { useMemo } from "react";

import { boardModel, GUESTS_KEY, groupKey, type BoardModel } from "@/components/board/model";
import { useDevices } from "@/lib/devices";
import { useFeatures } from "@/lib/features";
import { useT } from "@/lib/i18n";
import { guestLook } from "@/lib/look";
import { useSettings } from "@/lib/settings-context";
import type { Device, Group, GuestSettings, MapData } from "@/lib/types";
import { useResource } from "@/lib/use-resource";

const NONE: Device[] = [];

/** Everything the board and the lists around it show: devices, guests, groups and what the network map says is infrastructure. */
export function useBoard(initial?: { devices?: Device[]; groups?: Group[] }) {
  const t = useT();
  const { features } = useFeatures();
  const { settings } = useSettings();
  const list = useDevices(initial);
  const withGuests = Boolean(features?.guests?.enabled);
  const { data: guests } = useResource<Device[]>(withGuests ? "/devices?access=guest" : null, { refreshMs: 15_000 });
  const { data: rules } = useResource<GuestSettings>(withGuests ? "/guests/settings" : null, { refreshMs: 60_000 });
  const { data: map } = useResource<MapData>("/map");
  const { devices, groups } = list;
  const { gateway } = settings.network;
  const guestDevices = guests ?? NONE;
  const model: BoardModel = useMemo(() => boardModel({
    devices, groups, gateway,
    links: map?.links ?? [],
    guests: withGuests ? { name: t("common.guests"), look: guestLook(features), members: guestDevices, hours: rules?.hours ?? null } : null,
  }), [devices, groups, gateway, map, withGuests, guestDevices, rules, features, t]);
  return { ...list, model, guests: guestDevices, links: map?.links ?? [], loaded: list.data !== undefined && list.groupsLoaded };
}

export { GUESTS_KEY, groupKey };
