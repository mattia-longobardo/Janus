"use client";

import { useSearchParams } from "next/navigation";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";

import { Board, hasProblem, Pin, ZoneLabel, type BoardProps } from "@/components/board/board";
import { zoneKeyOf } from "@/components/board/model";
import type { useBoard } from "@/components/board/use-board";
import { Banner, ErrorState, Skeleton } from "@/components/kit/states";
import { PageBanners } from "@/components/kit/page";
import { Segmented, Status } from "@/components/kit/basics";
import { countStates } from "@/components/overview/data";
import { Feed } from "@/components/overview/feed";
import { GroupView } from "@/components/overview/group-view";
import { Inspector } from "@/components/overview/inspector";
import { useCanEdit } from "@/lib/can-edit";
import { Title, useT } from "@/lib/i18n";
import { useShell } from "@/lib/shell-context";
import type { Device } from "@/lib/types";

/** The part of the window the glass covers: the panel is on the right, or at the bottom up to 1099 px. */
const inset = () => (window.innerWidth >= 1100 ? { l: 260, r: 438, t: 90, b: 70 } : { l: 92, r: 14, t: 90, b: window.innerHeight * 0.46 + 60 });

const WIDE = "(min-width: 1100px)";
const onWide = (change: () => void) => {
  const query = window.matchMedia?.(WIDE);
  query?.addEventListener("change", change);
  return () => query?.removeEventListener("change", change);
};
/** Below 1100 px the board is too small to tap single devices: only groups. */
const useWide = () => useSyncExternalStore(onWide, () => window.matchMedia?.(WIDE).matches ?? true, () => true);

/** Overview on a wide screen: the board behind, on glass the status, the filters and one panel (list, group or device). */
export function DesktopOverview({ data, quarantined }: { data: ReturnType<typeof useBoard>; quarantined: boolean }) {
  const t = useT();
  const wide = useWide();
  const params = useSearchParams();
  const panel = useRef<HTMLElement>(null);
  const [selected, setSelected] = useState({ zone: params.get("grp"), device: params.get("sel") });
  const [show, setShow] = useState<"all" | "problems">(params.get("filter") === "problems" ? "problems" : "all");
  const { model, devices, groups, guests, links, look } = data;
  const everyone = useMemo(() => [...devices, ...guests], [devices, guests]);
  const zone = model.zones.find((z) => z.key === selected.zone);
  const device = everyone.find((d) => d.id === selected.device);

  function select(next: { zone: string | null; device: string | null }, focus = true) {
    setSelected(next);
    const url = new URL(window.location.href);
    for (const [key, value] of [["grp", next.zone], ["sel", next.device]] as const) value ? url.searchParams.set(key, value) : url.searchParams.delete(key);
    window.history.replaceState(null, "", url);
    if (focus) panel.current?.focus({ preventScroll: true });
  }
  const onZone = (key: string) => select({ zone: key, device: null });
  const onDevice = (d: Device) => select({ zone: zoneKeyOf(d) || null, device: d.id });

  return (
    <main id="content" className="overview" tabIndex={-1}>
      <Title>{t("shell.overview")}</Title>
      <Board
        model={model} group={zone?.key} device={device?.id} problemsOnly={show === "problems"} mode={wide ? "full" : "groups"} inset={inset} onGroup={onZone} onDevice={onDevice}
        fallback={<FlatBoard model={model} group={zone?.key} device={device?.id} problemsOnly={show === "problems"} onGroup={onZone} onDevice={onDevice} />}
      />
      <StatusBar devices={everyone} />
      <Notices />
      <aside className="panel lg" ref={panel} tabIndex={-1} aria-label={t("common.details")}>
        {data.loaded && data.error && <Banner title={t("common.loadError")}>{data.error}</Banner>}
        {!data.loaded ? (data.error ? <ErrorState title={t("common.loadError")} text={data.error} onRetry={data.reload} /> : <Skeleton rows={8} />)
          : device ? <Inspector key={device.id} device={device} zone={model.zones.find((z) => z.key === zoneKeyOf(device))} groups={groups} devices={devices} links={links} onBack={() => select({ zone: selected.zone, device: null })} onChanged={data.reload} />
          : zone ? <GroupView zone={zone} onBack={() => select({ zone: null, device: null })} onDevice={onDevice} />
          : <Feed devices={devices} zones={model.zones} look={look} quarantined={quarantined} onZone={onZone} onDevice={onDevice} onChanged={data.reload} />}
      </aside>
      <div className="dock lg" role="group" aria-label={t("overview.filters")}>
        <Segmented label={t("common.show")} value={show} onChange={setShow} options={[{ value: "all", label: t("common.all") }, { value: "problems", label: t("overview.problemsOnly") }]} />
        <select className="input" aria-label={t("common.group")} value={zone?.key ?? ""} onChange={(e) => select({ zone: e.target.value || null, device: null }, false)}>
          <option value="">{t("overview.allGroups")}</option>
          {model.zones.map((z) => <option key={z.key} value={z.key}>{z.name}</option>)}
        </select>
      </div>
    </main>
  );
}

function StatusBar({ devices }: { devices: Device[] }) {
  const t = useT();
  const n = countStates(devices);
  const known = devices.length - n.wait;
  return (
    <section className="status lg" aria-label={t("overview.status")}>
      <h1>{t("shell.overview")}</h1>
      <p className="statusline">
        <Status state="ok"><b className="num">{t("overview.onlineOf", { on: n.ok, total: known })}</b>{"\u00a0"}{t("overview.onlineWord")}</Status>
        <Status state="off"><b className="num">{n.off}</b>{"\u00a0"}{t("overview.offlineWord")}</Status>
        {n.down > 0 && <Status state="down"><b className="num">{n.down}</b>{"\u00a0"}{t("overview.blockedWord", { n: n.down })}</Status>}
        {n.wait > 0 && <Status state="wait"><b className="num">{n.wait}</b>{"\u00a0"}{t("overview.pendingWord")}</Status>}
      </p>
    </section>
  );
}

/** Janus not answering, read-only account: over the board, under the status. */
function Notices() {
  const canEdit = useCanEdit();
  const { offline } = useShell();
  return canEdit && !offline ? null : <div className="notices lg"><PageBanners /></div>;
}

/** Without WebGL2: the same groups on a flat grid, with the same pins and actions. */
export function FlatBoard({ model, group, device, problemsOnly, onGroup, onDevice }: Pick<BoardProps, "model" | "group" | "device" | "problemsOnly" | "onGroup" | "onDevice">) {
  return (
    <div className="stage no3d">
      <div className="fb2d">
        {model.zones.map((z) => (
          <section key={z.key}>
            <ZoneLabel zone={z} pressed={group === z.key} onGroup={onGroup} />
            <div>{z.members.map((d) => <Pin key={d.id} device={d} zone={z} pressed={device === d.id} dim={problemsOnly && !hasProblem(d)} onDevice={onDevice} />)}</div>
          </section>
        ))}
      </div>
    </div>
  );
}
