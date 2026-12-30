"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";

import { MAP_BOX_CLASS, MapPlaceholder } from "@/app/(app)/map/placeholder";
import { PageHeader, Segmented } from "@/components/ui";
import { useSettings } from "@/lib/settings-context";
import type { Device, Group } from "@/lib/types";
import { useResource } from "@/lib/use-resource";

// Both views are separate chunks: React Flow (and html-to-image) only for the editor, three.js only once the 3D view
// starts (map-3d.tsx imports it with import()). The placeholders keep the exact box, so nothing shifts while they load.
const MapEditor = dynamic(() => import("@/app/(app)/map/map-editor"), { ssr: false, loading: () => <MapPlaceholder toolbar /> });
const Map3D = dynamic(() => import("@/app/(app)/map/map-3d"), { ssr: false, loading: () => <MapPlaceholder /> });

type View = "edit" | "3d";

export default function MapPage() {
  const { settings } = useSettings();
  const devicesRes = useResource<Device[]>("/devices", { refreshMs: 15_000 });
  const groupsRes = useResource<Group[]>("/groups");
  const [view, setView] = useState<View>("edit");
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("view") === "3d") setView("3d");
  }, []);
  function choose(next: View) {
    setView(next);
    const url = new URL(window.location.href);
    if (next === "3d") url.searchParams.set("view", "3d");
    else url.searchParams.delete("view");
    window.history.replaceState(null, "", url);
  }
  const devices = useMemo(() => (devicesRes.data ?? []).filter((d) => d.access !== "blocked"), [devicesRes.data]);
  const online = devices.filter((d) => d.online && d.access !== "pending").length;
  const pending = devices.filter((d) => d.access === "pending").length;

  return (
    <>
      <PageHeader
        title="Network map"
        facts={[
          { label: "Devices", value: devicesRes.data ? devices.length : "…", mono: true },
          { label: "Online", value: devicesRes.data ? online : "…", mono: true },
          { label: "Pending", value: devicesRes.data ? pending : "…", mono: true },
        ]}
        actions={
          <Segmented
            label="Map view"
            value={view}
            onChange={choose}
            options={[
              { value: "edit", label: "Edit layout" },
              { value: "3d", label: "3D view" },
            ]}
          />
        }
      />
      {view === "edit" ? (
        <MapEditor devicesAll={devicesRes.data} groupsAll={groupsRes.data} error={devicesRes.error ?? groupsRes.error} />
      ) : (
        <section aria-label="3D view" className={MAP_BOX_CLASS}>
          <Map3D devices={devicesRes.data ?? []} groups={groupsRes.data ?? []} gatewayIp={settings.network.gateway} onEditor={() => choose("edit")} />
        </section>
      )}
    </>
  );
}
