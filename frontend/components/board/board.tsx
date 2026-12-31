"use client";

import clsx from "clsx";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { layoutBoard, type BoardLayout } from "@/components/board/layout";
import type { BoardModel, Zone } from "@/components/board/model";
import type { BoardHandle, Inset } from "@/components/board/scene";
import { GroupGlyph } from "@/components/icons";
import { colorProps } from "@/lib/colors";
import { useT } from "@/lib/i18n";
import { stateOf } from "@/lib/status";
import type { Device } from "@/lib/types";
import { vars } from "@/lib/vars";

const NO_INSET: Inset = { l: 0, r: 0, t: 0, b: 0 };

export interface BoardProps {
  model: BoardModel;
  /** Selected group (camera on it) and device. */
  group?: string | null;
  device?: string | null;
  problemsOnly?: boolean;
  /** "full": pins are buttons. "groups": pins are dots, only groups are buttons (phone, small windows). "still": a picture. */
  mode: "full" | "groups" | "still";
  inset?: () => Inset;
  onGroup?: (key: string) => void;
  onDevice?: (device: Device) => void;
  /** In place of the board without WebGL2, or with ?no3d. */
  fallback: ReactNode;
}

const flag = (name: string) => new URLSearchParams(window.location.search).has(name);

/** The network in 3D: three.js draws the board, React draws the pins and labels over it. */
export function Board({ model, group = null, device = null, problemsOnly = false, mode, inset, onGroup, onDevice, fallback }: BoardProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const handle = useRef<BoardHandle | null>(null);
  const [flat, setFlat] = useState(false);
  const [ready, setReady] = useState(false);
  const still = mode === "still";
  const [fps, setFps] = useState<string>();
  const latest = useRef({ model, group, inset });
  latest.current = { model, group, inset };

  useEffect(() => {
    let live = true;
    void import("@/components/board/scene").then(({ createBoard, hasWebGL2 }) => {
      if (!live || !canvas.current || !overlay.current) return;
      if (flag("no3d") || !hasWebGL2()) return setFlat(true);
      const labels = overlay.current;
      try {
        handle.current = createBoard({
          canvas: canvas.current,
          overlay: labels,
          interactive: !still,
          inset: () => latest.current.inset?.() ?? NO_INSET,
          colors: () => Object.fromEntries([...labels.querySelectorAll<HTMLElement>("[data-zone]")].map((el) => [el.dataset.zone ?? "", getComputedStyle(el).getPropertyValue("--gc")])),
          onFps: flag("fps") && !still ? setFps : undefined,
        });
        handle.current.update(latest.current.model, latest.current.group);
        setReady(true);
      } catch (err) {
        console.warn("board: WebGL2 did not start, showing the flat version", err);
        setFlat(true);
      }
    });
    return () => {
      live = false;
      handle.current?.dispose();
      handle.current = null;
    };
  }, [still]);

  useEffect(() => handle.current?.update(model, group), [model, group]);

  const layout = useMemo(() => layoutBoard(model), [model]);

  if (flat) return <>{fallback}</>;
  return (
    <div className={clsx("stage", ready && "is-in")}>
      <canvas ref={canvas} aria-hidden="true" />
      <div className="pins" data-mode={mode} ref={overlay}>
        {model.zones.map((zone) => <ZonePins key={zone.key} zone={zone} layout={layout} {...{ group, device, problemsOnly, mode, onGroup, onDevice }} />)}
        {mode === "full" && model.hardware.map((h) => h.device && <HardwareLabel key={h.key} device={h.device} pressed={device === h.key} onDevice={onDevice} />)}
      </div>
      {fps && <output className="fps">{fps}</output>}
    </div>
  );
}

function ZonePins({ zone, layout, group, device, problemsOnly, mode, onGroup, onDevice }: { zone: Zone; layout: BoardLayout } & Pick<BoardProps, "group" | "device" | "problemsOnly" | "mode" | "onGroup" | "onDevice">) {
  const away = Boolean(group) && group !== zone.key;
  return (
    <>
      <ZoneLabel zone={zone} more={layout.hidden[zone.key]} dim={away} pressed={group === zone.key} onGroup={mode === "still" ? undefined : onGroup} />
      {zone.members.filter((d) => layout.pins[d.id]).map((d, i) => (
        <Pin key={d.id} device={d} zone={zone} index={i} dim={away || (Boolean(problemsOnly) && !hasProblem(d))} pressed={device === d.id} onDevice={mode === "full" ? onDevice : undefined} />
      ))}
    </>
  );
}

export const hasProblem = (device: Device): boolean => device.health !== "ok" || device.access === "blocked";

export function ZoneLabel({ zone, more = 0, dim = false, pressed, onGroup }: { zone: Zone; /** Devices without a pin: the tray is full. */ more?: number; dim?: boolean; pressed: boolean; onGroup?: (key: string) => void }) {
  const t = useT();
  const inner = <><span className="zone__n">{zone.name}</span><span className="zone__m num">{zone.online}/{zone.members.length}<span className="vh"> {t("overview.onlineWord")}</span>{more > 0 && ` · +${more}`}</span></>;
  const props = { className: clsx("zone", dim && "is-dim"), "data-zone": zone.key, ...colorProps(zone.look.color) };
  return onGroup ? <button type="button" aria-pressed={pressed} onClick={() => onGroup(zone.key)} {...props}>{inner}</button> : <span aria-hidden="true" {...props}>{inner}</span>;
}

/** A device in its tray. Without `onDevice` it is only a dot: the way in is its group. */
export function Pin({ device, zone, index = 0, dim = false, pressed, onDevice }: { device: Device; zone: Zone; index?: number; dim?: boolean; pressed: boolean; onDevice?: (device: Device) => void }) {
  const t = useT();
  const state = stateOf(device);
  const color = colorProps(zone.look.color);
  const props = { className: clsx("pin", dim && "is-dim"), "data-s": state, "data-pin": device.id, "data-g": color["data-g"] };
  const own = zone.look.color && color["data-g"] === "custom" ? zone.look.color : undefined;
  const { ref } = vars({ "--i": String(Math.min(index, 40)), "--gc": own });
  if (!onDevice) return <span ref={ref} aria-hidden="true" {...props}><GroupGlyph name={zone.look.icon} /></span>;
  return (
    <button ref={ref} type="button" aria-pressed={pressed} onClick={() => onDevice(device)} {...props}>
      <GroupGlyph name={zone.look.icon} />
      <span className="pin__n">{device.name}</span>
      <span className="vh">, {t(`common.state.${state}`)}, {zone.name}</span>
    </button>
  );
}

function HardwareLabel({ device, pressed, onDevice }: { device: Device; pressed: boolean; onDevice?: (device: Device) => void }) {
  const t = useT();
  const state = stateOf(device);
  return (
    <button type="button" className="hw" data-hw={device.id} data-s={state} aria-pressed={pressed} onClick={() => onDevice?.(device)}>
      <i className="led" aria-hidden="true" />{device.name}<span className="vh">, {t(`common.state.${state}`)}</span>
    </button>
  );
}
