"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";

import { kindOf, type Kind } from "@/components/map3d/kinds";
import { relativeTime } from "@/lib/format";
import type { Device, Group } from "@/lib/types";
import { useMedia } from "@/lib/use-media";

// Scene units are floor pixels (about 1 px = 1 cm, small devices raised to a readable size).
// A part is [x, y, w, d, h, material, flags, z]. Flags: led (status light on the front), scr (glass front), round.
type Part = [number, number, number, number, number, "graphite" | "white" | "alu" | "concrete", string?, number?];

const KIT: Record<Kind, Part[]> = {
  switch: [[0, 0, 56, 22, 9, "graphite", "led"]],
  router: [[0, 0, 34, 22, 7, "white", "led"], [6, 2, 2, 2, 20, "graphite"], [16, 2, 2, 2, 22, "graphite"], [26, 2, 2, 2, 20, "graphite"]],
  server: [[0, 0, 18, 30, 40, "graphite", "led"]],
  nas: [[0, 0, 24, 26, 24, "graphite", "led"]],
  sbc: [[0, 0, 20, 14, 7, "white", "led"]],
  laptop: [[0, 0, 32, 22, 2, "alu", "led"], [0, 0, 32, 2, 22, "alu", "scr"]],
  phone: [[0, 6, 14, 8, 3, "graphite", "led"], [2, 6, 10, 2, 22, "graphite", "scr"]],
  tablet: [[0, 6, 26, 8, 3, "graphite", "led"], [1, 6, 24, 2, 18, "alu", "scr"]],
  tv: [[12, 6, 20, 10, 2, "graphite"], [20, 9, 4, 3, 6, "graphite"], [0, 9, 44, 3, 28, "graphite", "scr led", 6]],
  cast: [[0, 0, 12, 12, 3, "white", "led round"]],
  soundbar: [[0, 0, 46, 9, 6, "graphite", "led"]],
  plug: [[0, 0, 13, 13, 13, "white", "led"]],
  thermostat: [[2, 6, 10, 4, 4, "white"], [0, 6, 14, 3, 14, "alu", "scr", 3]],
  camera: [[2, 2, 8, 8, 2, "white"], [5, 5, 2, 2, 10, "white"], [0, 0, 12, 14, 8, "white", "led", 12]],
  doorbell: [[0, 0, 9, 5, 24, "graphite", "led"]],
  vacuum: [[0, 0, 30, 30, 6, "graphite", "led round"]],
  bulb: [[3, 3, 8, 8, 6, "alu"], [0, 0, 14, 14, 12, "white", "led round", 6]],
  unknown: [[0, 0, 18, 18, 12, "graphite", "led"]],
};

const size = (kind: Kind): [number, number] =>
  KIT[kind].reduce<[number, number]>(([w, d], [x, y, pw, pd]) => [Math.max(w, x + pw), Math.max(d, y + pd)], [0, 0]);

const WORLD_W = 560;
const MAX_PER_GROUP = 10;
const MAX_PENDING = 8;
const BASE = { rz: -32, rx: 58 };

type State = "on" | "off" | "wait";
type Placed = { id: string; kind: Kind; x: number; y: number; state: State; label: [string, string, string]; delay: number };
type Plate = { key: string; name: string; color: string; x: number; y: number; w: number; d: number; devices: Placed[]; more: number };

/** Packs each group's devices in rows by their real footprint, then places the plates in rows behind the gate. */
export function layoutGate(groups: Group[], approved: Device[], pending: Device[], gatewayIp: string, now: number) {
  let delay = 0;
  const plates: Plate[] = [];
  let px = 150;
  let py = 24;
  let rowDepth = 0;
  for (const g of groups) {
    const all = approved.filter((d) => d.group_id === g.id && d.static_ip !== gatewayIp);
    if (all.length === 0) continue;
    const list = all.slice(0, MAX_PER_GROUP);
    let x = 10;
    let y = 10;
    let rowD = 0;
    let maxW = 0;
    const devices: Placed[] = [];
    for (const d of list) {
      const kind = kindOf(d, groups);
      const [w, dd] = size(kind);
      if (x + w > 160 && x > 10) {
        x = 10;
        y += rowD + 22;
        rowD = 0;
      }
      devices.push({
        id: d.id, kind, x, y, state: d.online ? "on" : "off", delay: (delay++) * 40,
        label: [d.name, d.static_ip ?? d.last_ip ?? "no IP", d.online ? "Online" : `Offline, seen ${relativeTime(d.last_seen, now)}`],
      });
      x += w + 12;
      rowD = Math.max(rowD, dd);
      maxW = Math.max(maxW, x);
    }
    const w = maxW;
    const d = y + rowD + 22;
    if (px + w > WORLD_W && px > 150) {
      px = 150;
      py += rowDepth + 40;
      rowDepth = 0;
    }
    plates.push({ key: `g${g.id}`, name: g.name, color: g.color, x: px, y: py, w, d, devices, more: all.length - list.length });
    px += w + 20;
    rowDepth = Math.max(rowDepth, d);
  }
  const height = Math.max(300, py + rowDepth + 24);
  const waiting: Placed[] = pending.slice(0, MAX_PENDING).map((p, i) => ({
    id: p.id, kind: kindOf(p, groups), x: 40 + (i % 4) * 40, y: height - 100 + Math.floor(i / 4) * 40, state: "wait", delay: (delay++) * 40,
    label: [p.name, p.last_ip ?? "no IP", `Waiting for approval since ${relativeTime(p.first_seen, now)}`],
  }));
  return { plates, waiting, height: height + (pending.length > 4 ? 40 : 0) };
}

function DeviceBlock({ dev }: { dev: Placed }) {
  const [w, d] = size(dev.kind);
  return (
    <div
      className="gate-dev"
      data-state={dev.state}
      data-id={dev.id}
      style={{ left: dev.x, top: dev.y, width: w, height: d, "--d": `${dev.delay}ms` } as CSSProperties}
    >
      <i className="gate-sh" />
      {KIT[dev.kind].map(([x, y, pw, pd, ph, m, flags = "", z = 0], i) => (
        <div key={i} className={`gate-box m-${m} ${flags}`} style={{ left: x, top: y, width: pw, height: pd, "--h": `${ph}px`, "--z": `${z}px` } as CSSProperties}>
          <i className="y" />
          <i className="x" />
          <i className="t" />
        </div>
      ))}
    </div>
  );
}

function Status({ dev }: { dev: Placed }) {
  const [w, d] = size(dev.kind);
  return <i className="gate-st" data-state={dev.state} style={{ left: dev.x + w / 2 - 4, top: dev.y + d + 6 }} />;
}

/**
 * Overview scene "Gate". Pure CSS 3D, driven by the same data as the page. Drag turns it within ±40° on pointer
 * devices; touch screens and reduced motion get a still scene. The box keeps a fixed height, so it never shifts the
 * page while it builds (LCP/CLS).
 */
export function GateScene({ groups, approved, pending, gatewayIp }: { groups: Group[]; approved: Device[]; pending: Device[]; gatewayIp: string }) {
  const reduced = useMedia("(prefers-reduced-motion: reduce)");
  const coarse = useMedia("(pointer: coarse)");
  const still = reduced || coarse;
  const [now] = useState(() => Date.now());
  const layout = useMemo(() => layoutGate(groups, approved, pending, gatewayIp, now), [groups, approved, pending, gatewayIp, now]);
  const scene = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const [angle, setAngle] = useState(BASE);
  const [intro, setIntro] = useState(true);
  const [hover, setHover] = useState<[string, string, string] | null>(null);
  const drag = useRef<{ x: number; y: number; rz: number; rx: number } | null>(null);
  const gateway = approved.find((d) => d.static_ip === gatewayIp);
  const fit = Math.min(1, 340 / layout.height);

  useEffect(() => {
    const id = window.setTimeout(() => setIntro(false), 2000);
    return () => window.clearTimeout(id);
  }, []);

  // Labels live in a flat overlay so devices never hide them; each follows the projected corner of its plate.
  useEffect(() => {
    const root = scene.current;
    if (!root) return;
    let frame = 0;
    const place = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = root.getBoundingClientRect();
        root.querySelectorAll<HTMLElement>(".gate-pin").forEach((pin) => {
          const label = root.querySelector<HTMLElement>(`.gate-label[data-for="${pin.dataset.key}"]`);
          if (!label) return;
          const r = pin.getBoundingClientRect();
          label.style.setProperty("--lx", `${r.left - box.left}px`);
          label.style.setProperty("--ly", `${r.top - box.top - 4}px`);
        });
      });
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(root);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [layout, angle, fit]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (still || e.pointerType === "touch") return;
    drag.current = { x: e.clientX, y: e.clientY, ...angle };
    scene.current?.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const start = drag.current;
    if (!start) return;
    setAngle({
      rz: Math.max(BASE.rz - 40, Math.min(BASE.rz + 40, start.rz + (e.clientX - start.x) * 0.25)),
      rx: Math.max(BASE.rx - 18, Math.min(BASE.rx + 10, start.rx - (e.clientY - start.y) * 0.15)),
    });
  };
  const onPointerOver = (e: React.PointerEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>(".gate-dev[data-id]");
    world.current?.querySelectorAll(".hl").forEach((x) => x.classList.remove("hl"));
    if (!el) return;
    el.classList.add("hl");
    const dev = [...layout.plates.flatMap((p) => p.devices), ...layout.waiting].find((d) => d.id === el.dataset.id);
    if (dev) setHover(dev.label);
  };

  const pins = [...layout.plates.map((p) => ({ key: p.key, name: p.more ? `${p.name} +${p.more}` : p.name })), { key: "gw", name: "Gateway" }];

  return (
    <div
      ref={scene}
      className="gate-scene"
      data-testid="gate-scene"
      data-static={still ? "true" : "false"}
      data-drag={still ? "false" : "true"}
      data-intro={intro && !reduced ? "true" : "false"}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
      onPointerOver={onPointerOver}
      onDoubleClick={() => setAngle(BASE)}
    >
      <div aria-hidden className="absolute inset-0">
        <div
          ref={world}
          className="gate-world"
          style={{ "--rz": `${angle.rz}deg`, "--rx": `${angle.rx}deg`, "--gate-h": `${layout.height}px`, "--gate-fit": fit } as CSSProperties}
        >
          <div className="gate-floor" />
          {layout.plates.map((p) => (
            <div key={p.key} className="gate-plate" style={{ "--pc": p.color, left: p.x, top: p.y, width: p.w, height: p.d } as CSSProperties}>
              <i className="gate-pin" data-key={p.key} />
              {p.devices.map((d) => (
                <DeviceBlock key={d.id} dev={d} />
              ))}
              {p.devices.map((d) => (
                <Status key={`s${d.id}`} dev={d} />
              ))}
            </div>
          ))}
          {/* The gate: two concrete pillars and a lintel, the gateway router between them. */}
          <div className="gate-plate" style={{ "--pc": "var(--accent)", left: 40, top: layout.height / 2 - 40, width: 76, height: 56 } as CSSProperties}>
            <i className="gate-pin" data-key="gw" />
            <div className="gate-dev" style={{ left: 4, top: 20, width: 68, height: 14 }}>
              {[0, 54].map((x) => (
                <div key={x} className="gate-box m-concrete" style={{ left: x, top: 0, width: 14, height: 14, "--h": "62px" } as CSSProperties}>
                  <i className="y" />
                  <i className="x" />
                  <i className="t" />
                </div>
              ))}
              <div className="gate-box m-concrete" style={{ left: 0, top: 0, width: 68, height: 14, "--h": "10px", "--z": "62px" } as CSSProperties}>
                <i className="y" />
                <i className="x" />
                <i className="t" />
              </div>
            </div>
            <DeviceBlock dev={{ id: gateway?.id ?? "gateway", kind: "router", x: 21, y: 26, state: "on", delay: 0, label: [gateway?.name ?? "Gateway", gatewayIp, "Gateway"] }} />
          </div>
          {layout.waiting.map((d) => (
            <DeviceBlock key={d.id} dev={d} />
          ))}
          {layout.waiting.map((d) => (
            <Status key={`s${d.id}`} dev={d} />
          ))}
        </div>
        {pins.map((p) => (
          <span key={p.key} className="gate-label" data-for={p.key}>
            {p.name}
          </span>
        ))}
        <div className="gate-caption">
          {hover ? (
            <>
              <b className="font-medium text-text">{hover[0]}</b>
              <span className="font-mono">{hover[1]}</span>
              <span>{hover[2]}</span>
            </>
          ) : (
            <span>{still ? "Point at a block to see the device." : "Drag to turn the view, double-click to reset. Point at a block to see the device."}</span>
          )}
        </div>
      </div>
    </div>
  );
}
