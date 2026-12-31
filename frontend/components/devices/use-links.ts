"use client";

import { useMemo } from "react";

import { useT } from "@/lib/i18n";
import type { Device, MapData } from "@/lib/types";
import { useResource } from "@/lib/use-resource";

/** How each device is connected, from the links of the network map: "Wi-Fi · ap-living". Empty text when the map does not say. */
export function useLinks(devices: readonly Device[]) {
  const t = useT();
  const links = useResource<MapData>("/map").data?.links;
  const names = useMemo(() => new Map(devices.map((d) => [d.id, d.name])), [devices]);
  const connection = (id: string): string => {
    const own = links?.filter((l) => l.source_id === id || l.target_id === id) ?? [];
    if (!own.length) return "";
    const kind = t(own[0].kind === "wifi" ? "devices.wifi" : "devices.wired");
    if (own.length > 1) return t("devices.links", { n: own.length });
    const other = names.get(own[0].source_id === id ? own[0].target_id : own[0].source_id);
    return other ? `${kind} · ${other}` : kind;
  };
  return { known: Boolean(links?.length), connection };
}
