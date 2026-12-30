"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";

import { kindOf } from "@/components/map3d/kinds";
import type { MapScene, SceneData, SceneDevice, SceneStats } from "@/components/map3d/types";
import { useResolvedTheme } from "@/components/theme-toggle";
import { Button, Led } from "@/components/ui";
import { deviceIp, relativeTime } from "@/lib/format";
import { NEUTRAL_COLOR } from "@/lib/group-icons";
import type { Device, Group } from "@/lib/types";

type State = "loading" | "ready" | "fallback";

function sceneDevice(d: Device, groups: Group[]): SceneDevice {
  const group = groups.find((g) => g.id === d.group_id);
  const pending = d.access === "pending";
  return {
    id: d.id,
    name: d.name,
    ip: pending ? d.last_ip : deviceIp(d),
    online: d.online,
    pending,
    kind: kindOf(d, groups),
    status: pending ? "Waiting for approval" : d.online ? "Online" : `Offline, seen ${relativeTime(d.last_seen)}`,
    group: pending ? null : (group?.name ?? null),
  };
}

/** The data of the 2D map in the shape the 3D scene draws: gateway, one plate per group, pending at the gate. */
export function sceneData(devices: Device[], groups: Group[], gatewayIp: string): SceneData {
  const visible = devices.filter((d) => d.access !== "blocked" && d.access !== "guest");
  const gw = visible.find((d) => d.access !== "pending" && deviceIp(d) === gatewayIp);
  const gateway: SceneDevice = gw
    ? { ...sceneDevice(gw, groups), kind: "router", status: "Gateway" }
    : { id: null, name: "Gateway", ip: gatewayIp || null, online: true, pending: false, kind: "router", status: "Gateway", group: null };
  const members = visible.filter((d) => d !== gw && d.access !== "pending");
  const byGroup = groups
    .map((g) => ({ key: `g${g.id}`, name: g.name, color: g.color, devices: members.filter((d) => d.group_id === g.id).map((d) => sceneDevice(d, groups)) }))
    .filter((g) => g.devices.length > 0);
  const loose = members.filter((d) => !groups.some((g) => g.id === d.group_id));
  if (loose.length) byGroup.push({ key: "none", name: "Unassigned", color: NEUTRAL_COLOR, devices: loose.map((d) => sceneDevice(d, groups)) });
  const pending = visible.filter((d) => d.access === "pending").map((d) => sceneDevice(d, groups));
  return { gateway, groups: byGroup, pending };
}

const NO_WEBGL = "WebGL 2 is off in this browser or the device does not support it.";

export default function Map3D({ devices, groups, gatewayIp, onEditor }: { devices: Device[]; groups: Group[]; gatewayIp: string; onEditor: () => void }) {
  const router = useRouter();
  const theme = useResolvedTheme();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<MapScene | null>(null);
  const [state, setState] = useState<State>("loading");
  const [reason, setReason] = useState("");
  const [stats, setStats] = useState<SceneStats>({ calls: 0, triangles: 0, fps: 0 });
  const [rotating, setRotating] = useState(false);
  const [info, setInfo] = useState<SceneDevice | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const data = useMemo(() => sceneData(devices, groups, gatewayIp), [devices, groups, gatewayIp]);
  const dataRef = useRef(data);
  dataRef.current = data;

  useEffect(() => {
    const canvas = canvasRef.current;
    const labels = labelsRef.current;
    if (!canvas || !labels) return;
    let cancelled = false;
    // Budget gate: no WebGL 2 -> 2D fallback, before the 3D chunk is even downloaded.
    const weak = (navigator.hardwareConcurrency || 8) <= 4 || ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 4;
    const context = canvas.getContext("webgl2", { antialias: !weak, alpha: false, depth: true, stencil: false, powerPreference: "low-power" });
    if (!context) {
      setReason(NO_WEBGL);
      setState("fallback");
      return;
    }
    const lost = (event: Event) => {
      event.preventDefault();
      setReason("The graphics context was lost, for example after the device went to power saving.");
      setState("fallback");
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
    canvas.addEventListener("webglcontextlost", lost);
    import("@/components/map3d/scene")
      .then(({ createMapScene }) => {
        if (cancelled) return;
        const scene = createMapScene({
          canvas,
          context,
          labels,
          weak,
          reduced: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
          small: window.innerWidth < 768,
          onHover: setInfo,
          onOpen: (d) => d.id && router.push(`/devices/${d.id}?from=map`),
          onStats: setStats,
          onAutoRotate: setRotating,
        });
        sceneRef.current = scene;
        scene.setData(dataRef.current);
        setState("ready");
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setReason(err instanceof Error ? err.message : "The 3D view could not start.");
        setState("fallback");
      });
    return () => {
      cancelled = true;
      canvas.removeEventListener("webglcontextlost", lost);
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, [router]);

  // The device list refreshes every 15 s: rebuild the scene only when something it draws changed.
  const drawn = useMemo(() => JSON.stringify(data, (k, v) => (k === "status" ? undefined : v)), [data]);
  useEffect(() => {
    sceneRef.current?.setData(dataRef.current);
  }, [drawn]);
  useEffect(() => {
    sceneRef.current?.refreshTheme();
  }, [theme]);

  // Keyboard: arrows walk through the devices, Enter opens the highlighted one, Escape clears.
  function onKey(event: KeyboardEvent<HTMLCanvasElement>) {
    const scene = sceneRef.current;
    if (!scene) return;
    const count = scene.devices().length;
    if (!count) return;
    let next = cursor;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = cursor === null ? 0 : (cursor + 1) % count;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = cursor === null ? count - 1 : (cursor - 1 + count) % count;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = count - 1;
    else if (event.key === "Escape") next = null;
    else if (event.key === "Enter" && cursor !== null) {
      const d = scene.devices()[cursor];
      if (d?.id) router.push(`/devices/${d.id}?from=map`);
      return;
    } else return;
    event.preventDefault();
    setCursor(next);
    setInfo(scene.select(next));
  }

  const online = data.groups.reduce((n, g) => n + g.devices.filter((d) => d.online).length, 0);
  const offline = data.groups.reduce((n, g) => n + g.devices.filter((d) => !d.online).length, 0);

  return (
    <div
      data-testid="map3d"
      data-state={state}
      data-draw-calls={stats.calls}
      data-triangles={stats.triangles}
      data-fps={stats.fps}
      data-autorotate={String(rotating)}
      className="relative h-full w-full bg-card"
    >
      <canvas
        ref={canvasRef}
        tabIndex={state === "ready" ? 0 : -1}
        aria-label="3D view of the network. Use the arrow keys to go through the devices and Enter to open one. The device list has the same data."
        onKeyDown={onKey}
        className="block h-full w-full touch-none outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
        hidden={state === "fallback"}
      />
      <div ref={labelsRef} aria-hidden className="pointer-events-none absolute inset-0 hidden overflow-hidden md:block [&>span]:absolute [&>span]:left-0 [&>span]:top-0 [&>span]:whitespace-nowrap [&>span]:rounded [&>span]:bg-card [&>span]:px-2 [&>span]:py-0.5 [&>span]:text-xs [&>span]:text-text [&>span]:shadow-[inset_0_0_0_1px_var(--line2)]" />
      {state === "loading" && <p className="absolute inset-0 grid place-content-center text-sm text-text2">Loading the 3D view…</p>}
      {state === "ready" && (
        <>
          <div className="absolute left-4 top-4 grid gap-1.5 rounded-[10px] bg-card/90 px-3.5 py-3 text-[13px] text-text2 shadow-[inset_0_0_0_1px_var(--line)]">
            <span className="flex items-center gap-2"><Led state="on" /><b className="font-mono font-medium text-text">{online}</b>online</span>
            <span className="flex items-center gap-2"><Led state="off" /><b className="font-mono font-medium text-text">{offline}</b>offline</span>
            <span className="flex items-center gap-2"><Led state="wait" /><b className="font-mono font-medium text-text">{data.pending.length}</b>at the gate</span>
          </div>
          <div className="absolute right-4 top-4 hidden gap-1 rounded-[10px] bg-card/90 px-3.5 py-3 text-[13px] text-text2 shadow-[inset_0_0_0_1px_var(--line)] md:grid">
            <span>Drag to turn, scroll to zoom</span>
            <span>Click a device to open it</span>
          </div>
          <div
            aria-live="polite"
            className="absolute bottom-4 left-4 right-4 grid gap-0.5 rounded-[10px] bg-card/90 px-3.5 py-3 text-[13px] text-text2 shadow-[inset_0_0_0_1px_var(--line)] md:right-auto md:min-w-60"
          >
            {info ? (
              <>
                <b className="font-medium text-text">{info.name}</b>
                <span className="whitespace-nowrap font-mono">{info.ip ?? "no IP"}</span>
                <span>{[info.status, info.group].filter(Boolean).join(", ")}</span>
              </>
            ) : (
              <span>Point at a device to see it</span>
            )}
          </div>
        </>
      )}
      {state === "fallback" && (
        <div role="alert" className="absolute inset-0 grid place-content-center justify-items-center gap-3 p-6 text-center">
          <b className="text-base font-medium text-text">3D view is not available on this device</b>
          <span className="max-w-prose text-sm text-text2">{reason}</span>
          <Button onClick={onEditor}>Open the 2D map</Button>
        </div>
      )}
    </div>
  );
}

