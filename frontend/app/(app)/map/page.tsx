"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";

import { BoardScreen } from "@/components/board/board-screen";
import { DesktopPage } from "@/components/kit/page";
import { Skeleton } from "@/components/kit/states";
import { PhoneMap } from "@/components/map/phone-map";
import { useT } from "@/lib/i18n";
import { usePhone } from "@/lib/layout";

function Loading() {
  const t = useT();
  return <DesktopPage title={t("shell.map")}><div className="card"><Skeleton rows={8} /></div></DesktopPage>;
}

// Its own chunk, fetched only here. Never on the server: xyflow's HTML has `style` attributes, which the CSP refuses.
const DesktopMap = dynamic(() => import("@/components/map/canvas"), { ssr: false, loading: Loading });

export default function MapPage() {
  const phone = usePhone();
  const board = useSearchParams().get("view") === "board";
  if (!phone) return <DesktopMap />;
  return board ? <BoardScreen /> : <PhoneMap />;
}
