"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import type { MapState } from "@/components/map/use-map";
import { api } from "@/lib/api";
import { autoLayout, type Point } from "@/lib/map-layout";
import type { MapData, MapLink } from "@/lib/types";

/** Bumped when the automatic layout changes so much that older saved positions no longer fit (backend/app/api/map.py). */
const LAYOUT_VERSION = 3;

/** Where the devices are: saved positions, moved by hand, or laid out again. Errors go to the caller. */
export function useLayout({ devices, groups, gatewayIp, links, mapData, reloadMap, ready }: MapState) {
  const [moved, setMoved] = useState<Record<string, Point> | null>(null);
  const saved = useMemo(() => {
    const auto = autoLayout(devices, groups, gatewayIp, links);
    if (mapData?.layout_version !== LAYOUT_VERSION) return auto;
    return { ...auto, ...Object.fromEntries(mapData.positions.filter((p) => auto[p.device_id]).map((p) => [p.device_id, { x: p.x, y: p.y }])) };
  }, [devices, groups, gatewayIp, links, mapData]);
  const positions = useMemo(() => (moved ? { ...saved, ...moved } : saved), [saved, moved]);

  // A device deleted meanwhile must not come back with its position.
  useEffect(() => {
    if (moved && Object.keys(moved).some((id) => !saved[id]) && ready) setMoved(Object.fromEntries(Object.entries(moved).filter(([id]) => saved[id])));
  }, [moved, saved, ready]);

  const move = useCallback((changes: Record<string, Point>) => setMoved((current) => ({ ...current, ...changes })), []);
  const store = async (next: Record<string, Point>) => {
    await api.put("/map/positions", Object.entries(next).map(([device_id, p]) => ({ device_id, ...p })));
    await reloadMap();
    setMoved(null);
  };

  return {
    positions,
    dirty: moved !== null,
    move,
    arrange: () => setMoved(autoLayout(devices, groups, gatewayIp, links)),
    revert: () => setMoved(null),
    save: () => store(positions),
    /** Puts `link` in the place of `old` (either can be missing), then lays the map out again: a new uplink changes the rows. */
    replaceLink: async (old: MapLink | null, link: Omit<MapLink, "id"> | null) => {
      const samePair = old && link && [old.source_id, old.target_id].sort().join() === [link.source_id, link.target_id].sort().join();
      if (samePair) await api.del(`/map/links/${old.id}`);
      try {
        if (link) await api.post("/map/links", link);
      } catch (err) {
        if (samePair) await api.post("/map/links", { source_id: old.source_id, target_id: old.target_id, kind: old.kind, label: old.label });
        throw err;
      }
      if (old && !samePair) await api.del(`/map/links/${old.id}`);
      const fresh = await api.get<MapData>("/map");
      await store(autoLayout(devices, groups, gatewayIp, fresh.links));
    },
  };
}

export type LayoutState = ReturnType<typeof useLayout>;
