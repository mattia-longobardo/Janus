"use client";

import { useMemo } from "react";

import { uplinks } from "@/components/map/tree";
import { useDevices } from "@/lib/devices";
import { topology } from "@/lib/map-layout";
import { useSettings } from "@/lib/settings-context";
import type { MapData } from "@/lib/types";
import { useResource } from "@/lib/use-resource";

/** Devices, groups and links, and what is plugged into what. Both layouts of /map use it. */
export function useMap() {
  const { devices, groups, look, groupName, data, groupsLoaded, error, reload } = useDevices();
  const map = useResource<MapData>("/map");
  const gatewayIp = useSettings().settings.network.gateway;
  const links = useMemo(() => map.data?.links ?? [], [map.data]);
  const topo = useMemo(() => topology(devices, groups, gatewayIp, links), [devices, groups, gatewayIp, links]);
  const up = useMemo(() => uplinks(devices, links, topo), [devices, links, topo]);
  const mapData = map.data;
  const reloadMap = map.reload;
  const failure = error ?? map.error;
  const ready = data !== undefined && groupsLoaded && mapData !== undefined;
  return useMemo(() => ({
    devices, groups, look, groupName, links, topo, up, gatewayIp, ready, mapData, reloadMap, error: failure,
    reload: () => Promise.all([reload(), reloadMap()]),
  }), [devices, groups, look, groupName, links, topo, up, gatewayIp, ready, mapData, reloadMap, failure, reload]);
}

export type MapState = ReturnType<typeof useMap>;
