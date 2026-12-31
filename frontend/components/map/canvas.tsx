"use client";

import "@xyflow/react/dist/base.css";

import { applyNodeChanges, ConnectionMode, ReactFlow, ReactFlowProvider, useReactFlow, type Node, type NodeChange } from "@xyflow/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Btn } from "@/components/kit/basics";
import { useDialogs } from "@/components/kit/dialogs";
import { DesktopPage } from "@/components/kit/page";
import { Banner, EmptyState, ErrorState, Skeleton } from "@/components/kit/states";
import { LinkFilter } from "@/components/link-filter";
import { buildGraph, type View } from "@/components/map/build-nodes";
import { exportPng } from "@/components/map/export-png";
import { nodeTypes } from "@/components/map/nodes";
import { SidePanel } from "@/components/map/side-panel";
import { useLayout } from "@/components/map/use-layout";
import { useMap } from "@/components/map/use-map";
import { errorText } from "@/lib/api";
import { useCanEdit } from "@/lib/can-edit";
import { useFeatures } from "@/lib/features";
import { useT } from "@/lib/i18n";
import { TIER_W, type Point } from "@/lib/map-layout";
import { hasCapability } from "@/lib/provider-status";
import { useSettings } from "@/lib/settings-context";
import { stateOf } from "@/lib/status";

const FIT = { padding: { top: "20px", right: "20px", bottom: "64px", left: "20px" }, maxZoom: 1.2 } as const;
/** Side panel and its margin (.mside). */
const PANEL_W = 328;
const START: View = { link: "all", groupId: null, showIp: false };

function MapCanvas() {
  const t = useT();
  const flow = useReactFlow();
  const canEdit = useCanEdit();
  const { toast } = useDialogs();
  const { features } = useFeatures();
  const { network } = useSettings().settings;
  const state = useMap();
  const layout = useLayout(state);
  const [view, setView] = useState(START);
  const [selected, setSelected] = useState<{ id: string; focus: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const canvas = useRef<HTMLDivElement>(null);
  const quarantine = hasCapability(features, "dhcp", "quarantine") ? network : null;
  const { devices, ready } = state;

  const graph = useMemo(() => buildGraph(state, layout.positions, view, canEdit, quarantine, t), [state, layout.positions, view, canEdit, quarantine, t]);
  const [nodes, setNodes] = useState<Node[]>([]);
  useEffect(() => {
    // Keep what xyflow measured and what is being dragged; everything else follows the data.
    setNodes((previous) => {
      const known = new Map(previous.map((n) => [n.id, n]));
      return graph.nodes.map((n) => ({ ...n, measured: known.get(n.id)?.measured, dragging: known.get(n.id)?.dragging, selected: n.id === selected?.id }));
    });
  }, [graph, selected]);

  // Opens on the uplink chain at a size you can read, with the whole width in view; "Fit" shows everything.
  const show = useCallback(() => window.setTimeout(() => {
    const box = flow.getNodesBounds(flow.getNodes().filter((n) => n.type !== "wires"));
    const width = canvas.current?.clientWidth ?? 0;
    if (!box.width || !width) return;
    const zoom = Math.min(1.1, Math.max(0.7, (width - 40) / box.width));
    // Wider than the page: centred on the gateway instead.
    const modem = flow.getNode("modem")?.position.x ?? box.x;
    const x = box.width * zoom > width ? width / 2 - (modem + TIER_W / 2) * zoom : (width - box.width * zoom) / 2 - box.x * zoom;
    void flow.setViewport({ zoom, x, y: 20 - box.y * zoom });
  }, 60), [flow]);
  const filterKey = `${view.link}|${view.groupId}`;
  useEffect(() => {
    if (!ready) return;
    const id = show();
    return () => window.clearTimeout(id);
  }, [ready, filterKey, show]);

  const { move } = layout;
  const onNodesChange = useCallback((changes: NodeChange[]) => {
    setNodes((current) => applyNodeChanges(changes, current));
    const moves: Record<string, Point> = {};
    for (const c of changes) {
      if (c.type === "position" && c.position) moves[c.id] = c.position;
      if (c.type === "select") setSelected((now) => (c.selected ? { id: c.id, focus: false } : now?.id === c.id ? null : now));
    }
    if (Object.keys(moves).length) move(moves);
  }, [move]);

  // The panel covers the right side: bring the selected device out from under it.
  useEffect(() => {
    const node = selected && flow.getNode(selected.id);
    if (!node || !canvas.current) return;
    const { x, y, zoom } = flow.getViewport();
    const over = (node.position.x + (node.width ?? 0)) * zoom + x - (canvas.current.clientWidth - PANEL_W);
    if (over > 0) void flow.setViewport({ x: x - over, y, zoom });
  }, [selected, flow]);

  const device = devices.find((d) => d.id === selected?.id);
  function closePanel() {
    if (selected?.focus) canvas.current?.querySelector<HTMLElement>(`[data-id="${selected.id}"]`)?.focus();
    setSelected(null);
  }
  async function run(work: () => Promise<void>, failed: (reason: string) => string) {
    setBusy(true);
    try { await work(); } catch (err) { toast(failed(errorText(err, t))); } finally { setBusy(false); }
  }
  const save = () => run(async () => { await layout.save(); toast(t("map.saved")); }, (reason) => t("common.changeFailed", { reason }));
  const count = (which: "ok" | "off" | "wait") => devices.filter((d) => stateOf(d) === which).length;
  const set = (patch: Partial<View>) => { setSelected(null); setView((v) => ({ ...v, ...patch })); };
  const nothing = ready && (devices.length === 0 || !graph.nodes.some((n) => n.type === "device"));

  return (
    <DesktopPage
      title={t("shell.map")}
      actions={<>
        <Btn write disabled={!ready || graph.filtered} onClick={() => { layout.arrange(); show(); }}>{t("map.autoLayout")}</Btn>
        <Btn icon="download" disabled={!ready} busy={busy} onClick={() => void run(async () => { const el = canvas.current?.querySelector<HTMLElement>(".react-flow"); if (el) await exportPng(el); }, (reason) => t("map.exportFailed", { reason }))}>{t("map.exportPng")}</Btn>
      </>}
    >
      <div className="bar">
        <LinkFilter value={view.link} onChange={(link) => set({ link })} />
        <select className="input" aria-label={t("common.group")} value={view.groupId ?? ""} onChange={(e) => set({ groupId: e.target.value ? Number(e.target.value) : null })}>
          <option value="">{t("map.anyGroup")}</option>
          {state.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
        <label className="chk"><input type="checkbox" checked={view.showIp} onChange={(e) => setView((v) => ({ ...v, showIp: e.target.checked }))} />{t("map.showIp")}</label>
        {ready && <span className="count num">{t("map.counts", { online: count("ok"), offline: count("off"), pending: count("wait") })}</span>}
        <div className="seg2" role="group" aria-label={t("map.zoom")}>
          <button type="button" onClick={() => void flow.fitView(FIT)}>{t("map.fit")}</button>
          <button type="button" aria-label={t("map.zoomOut")} onClick={() => void flow.zoomOut()}>−</button>
          <button type="button" aria-label={t("map.zoomIn")} onClick={() => void flow.zoomIn()}>+</button>
        </div>
      </div>
      {state.error && ready && <Banner title={t("common.loadError")} action={<Btn onClick={() => void state.reload()}>{t("common.retry")}</Btn>}>{state.error}</Banner>}
      {!ready && <div className="card">{state.error ? <ErrorState title={t("common.loadError")} text={state.error} onRetry={() => void state.reload()} /> : <Skeleton rows={8} />}</div>}
      {ready && nothing && (
        <div className="card">
          {devices.length === 0
            ? <EmptyState icon="map" title={t("map.empty")} text={t("map.emptyText")} />
            : <EmptyState icon="search" title={t("map.noMatch")} text={t("map.noMatchText")}><Btn onClick={() => set({ link: "all", groupId: null })}>{t("map.clearFilters")}</Btn></EmptyState>}
        </div>
      )}
      {ready && !nothing && (
        <div className="map" ref={canvas} onKeyDownCapture={(e) => {
          const id = (e.target as HTMLElement).closest<HTMLElement>(".react-flow__node")?.dataset.id;
          // Enter opens the details and moves the focus there; Space only selects, so the arrows can move the device.
          if (e.key === "Enter" && id) { e.preventDefault(); e.stopPropagation(); setSelected({ id, focus: true }); }
        }}>
          <ReactFlow
            aria-label={t("map.canvas")}
            nodes={nodes} edges={graph.edges} nodeTypes={nodeTypes} onNodesChange={onNodesChange}
            nodesConnectable={false} edgesFocusable={false} deleteKeyCode={null} selectionKeyCode={null} multiSelectionKeyCode={null}
            zoomOnDoubleClick={false} connectionMode={ConnectionMode.Loose} minZoom={0.2} maxZoom={2} proOptions={{ hideAttribution: true }}
            ariaLabelConfig={{
              "node.a11yDescription.default": t("map.nodeHelp"), "node.a11yDescription.keyboardDisabled": t("map.nodeHelp"),
              "node.a11yDescription.ariaLiveMessage": ({ x, y }) => t("map.moved", { x: Math.round(x), y: Math.round(y) }), "edge.a11yDescription.default": "",
            }}
          />
          <Legend />
          {device && selected && (
            <SidePanel key={device.id} device={device} state={state} layout={layout} focus={selected.focus} onClose={closePanel} onRelayout={show} onOpen={() => { if (layout.dirty && canEdit) void save(); }} />
          )}
        </div>
      )}
      {layout.dirty && canEdit && (
        <div className="savebar" role="status">
          <span>{t("map.unsaved")}</span><span className="sp" />
          <Btn disabled={busy} onClick={layout.revert}>{t("common.cancel")}</Btn>
          <Btn kind="primary" busy={busy} onClick={() => void save()}>{t("common.save")}</Btn>
        </div>
      )}
    </DesktopPage>
  );
}

function Legend() {
  const t = useT();
  const line = (name: string) => <svg width="26" height="8" aria-hidden="true"><path className={name} d="M0 4H26" /></svg>;
  return (
    <p className="mleg">
      <span>{line("edge")}{t("map.wired")}</span>
      <span>{line("edge edge--wifi")}{t("map.wifi")}</span>
      <span>{line("edge edge--unset")}{t("map.legendUnset")}</span>
      <span className="mleg__g"><i data-g="iot" />{t("map.legendGroup")}</span>
    </p>
  );
}

export default function DesktopMap() {
  return <ReactFlowProvider><MapCanvas /></ReactFlowProvider>;
}
