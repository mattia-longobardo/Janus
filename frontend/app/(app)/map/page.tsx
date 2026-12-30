"use client";

import dynamic from "next/dynamic";

// @xyflow/react (and html-to-image, loaded on export) stay in their own chunks, fetched only on /map.
const MapView = dynamic(() => import("./map-view"), {
  loading: () => (
    <div aria-busy="true" aria-label="Loading the network map" className="h-[calc(100dvh-110px)] min-h-[640px] rounded-[14px] border border-line" />
  ),
});

export default function MapPage() {
  return <MapView />;
}
