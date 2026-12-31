import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { BOARD_W, HARDWARE_Z, type BoardLayout } from "@/components/board/layout";
import type { BoardModel, Hardware } from "@/components/board/model";
import type { State } from "@/lib/status";

/** Colours come from the design tokens of the page, so the board follows the theme. */
export interface Tokens {
  dark: boolean;
  color: (name: string) => THREE.Color;
  zone: (key: string) => THREE.Color;
  mix: (a: THREE.Color, b: THREE.Color, t: number) => THREE.Color;
}

export function isDark(): boolean {
  return getComputedStyle(document.documentElement).colorScheme.includes("dark");
}

export function readTokens(zones: Record<string, string>): Tokens {
  const css = getComputedStyle(document.documentElement);
  const parse = (value: string) => new THREE.Color(value.trim() || "#888888");
  return {
    dark: isDark(),
    color: (name) => parse(css.getPropertyValue(name)),
    zone: (key) => parse(zones[key] ?? ""),
    // In sRGB, as the design mixes them.
    mix: (a, b, t) => {
      const [x, y] = [a.getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace), b.getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace)];
      return new THREE.Color().setRGB(x.r + (y.r - x.r) * t, x.g + (y.g - x.g) * t, x.b + (y.b - x.b) * t, THREE.SRGBColorSpace);
    },
  };
}

type Place = [x: number, y: number, z: number];
const rounded = (w: number, h: number, d: number, radius: number) => new RoundedBoxGeometry(w, h, d, 2, Math.min(radius, w / 2, h / 2, d / 2));
const at = (geometry: THREE.BufferGeometry, [x, y, z]: Place) => geometry.translate(x, y, z);
const box = (w: number, h: number, d: number, place: Place) => at(new THREE.BoxGeometry(w, h, d), place);

/** The whole board. Still parts are merged, one draw call per material. Real proportions, nothing glows or floats. */
export function buildBoard(model: BoardModel, layout: BoardLayout, tokens: Tokens): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const { dark, color, mix } = tokens;
  const std = (c: THREE.Color, roughness = 0.9, metalness = 0) => new THREE.MeshStandardMaterial({ color: c, roughness, metalness });
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, shadow: { cast?: boolean; receive?: boolean } = {}, parent: THREE.Object3D = group) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = shadow.cast ?? false;
    mesh.receiveShadow = shadow.receive ?? false;
    parent.add(mesh);
    return mesh;
  };

  const base = color("--plan-board");
  const groove = std(mix(base, color("--ink"), dark ? 0.22 : 0.1));
  const centre = (layout.z0 + layout.z1) / 2;
  add(new THREE.PlaneGeometry(90, 90).rotateX(-Math.PI / 2).translate(0, -0.3, 0), new THREE.ShadowMaterial({ opacity: dark ? 0.5 : 0.14 }), { receive: true });
  add(at(rounded(BOARD_W, 0.3, layout.z1 - layout.z0, 0.08), [0, -0.15, centre]), std(base), { cast: true, receive: true });

  // A shallow tray per group, with its colour on the left edge.
  const rims: THREE.BufferGeometry[] = [];
  for (const [key, t] of Object.entries(layout.trays)) {
    const [w, d, cx, cz] = [t.x1 - t.x0, t.z1 - t.z0, (t.x0 + t.x1) / 2, (t.z0 + t.z1) / 2];
    add(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(cx, 0.004, cz), std(mix(base, tokens.zone(key), dark ? 0.045 : 0.05)), { receive: true });
    rims.push(at(rounded(w, 0.05, 0.06, 0.02), [cx, 0.025, t.z0]), at(rounded(w, 0.05, 0.06, 0.02), [cx, 0.025, t.z1]), at(rounded(0.06, 0.05, d, 0.02), [t.x1, 0.025, cz]));
    add(at(rounded(0.05, 0.05, d - 0.2, 0.02), [t.x0 + 0.08, 0.025, cz]), std(tokens.zone(key), 0.6));
  }
  if (rims.length) add(merge(rims), groove, { receive: true });
  const lines = traces(model, layout);
  if (lines.length) add(merge(lines), groove);

  for (const item of model.hardware) group.add(hardware(item, layout.hardware[item.key], tokens));
  return {
    group,
    dispose: () => {
      group.removeFromParent();
      group.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      });
    },
  };
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
  parts.forEach((p) => p.dispose());
  return merged;
}

/** Grooves from the switch (or the gateway) to every tray. Always off: Janus has no traffic data. */
function traces(model: BoardModel, layout: BoardLayout): THREE.BufferGeometry[] {
  if (!layout.bus.length) return [];
  const source = model.hardware.find((h) => h.kind === "switch") ?? model.hardware[0];
  const x = layout.hardware[source.key].x;
  const [left, right] = [-BOARD_W / 2 + 0.3, BOARD_W / 2 - 1.1];
  const line = (x1: number, z1: number, x2: number, z2: number) => {
    const length = Math.hypot(x2 - x1, z2 - z1) + 0.05;
    return box(x1 === x2 ? 0.035 : length, 0.01, x1 === x2 ? length : 0.035, [(x1 + x2) / 2, 0.006, (z1 + z2) / 2]);
  };
  const last = layout.bus[layout.bus.length - 1];
  return [
    line(x, HARDWARE_Z + 0.7, x, layout.bus[0]),
    ...layout.bus.map((z) => line(left, z, right, z)),
    ...(last > layout.bus[0] ? [line(left, layout.bus[0], left, last)] : []),
    ...Object.values(layout.trays).map((t) => line(t.x0 + 0.5, layout.bus[t.row], t.x0 + 0.5, t.z0)),
  ];
}

function hardware(item: Hardware, spot: { x: number; z: number }, { dark, color }: Tokens): THREE.Group {
  const group = new THREE.Group();
  group.position.set(spot.x, 0, spot.z);
  const std = (name: string, roughness: number, metalness = 0) => new THREE.MeshStandardMaterial({ color: color(name), roughness, metalness });
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, shadow = false) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = shadow;
    group.add(mesh);
  };
  const body = () => std(dark ? "--hw-body-d" : "--hw-body", 0.55, 0.15);
  const front = () => std("--hw-front", 0.45, 0.1);
  const holes: THREE.BufferGeometry[] = [];
  const lights: Record<"on" | "down" | "none", THREE.BufferGeometry[]> = { on: [], down: [], none: [] };
  const led = (x: number, y: number, z: number, state: State | null) =>
    lights[state === "ok" ? "on" : state === "down" ? "down" : "none"].push(at(new THREE.PlaneGeometry(0.05, 0.03), [x, y, z]));
  const feet = (w: number, d: number) => {
    for (const [fx, fz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) holes.push(at(new THREE.CylinderGeometry(0.06, 0.07, 0.03, 16), [fx * (w / 2 - 0.15), 0.015, fz * (d / 2 - 0.15)]));
  };

  if (item.kind === "switch") {
    // 8-port desktop switch, 25 x 3.2 x 12 cm: ports with their key notch and two LEDs each, vents on top.
    const [w, h, d, y] = [2.5, 0.32, 1.2, 0.19];
    add(at(rounded(w, h, d, 0.015), [0, y, 0]), body(), true);
    add(at(rounded(w - 0.02, h - 0.02, 0.02, 0.006), [0, y, d / 2]), front());
    for (let i = 0; i < 8; i++) {
      const x = -w / 2 + 0.35 + i * 0.24;
      holes.push(box(0.15, 0.11, 0.03, [x, y - 0.035, d / 2 + 0.002]), box(0.06, 0.03, 0.03, [x, y + 0.035, d / 2 + 0.002]));
      led(x - 0.045, y + 0.105, d / 2 + 0.012, item.ports[i] ?? null);
      led(x + 0.045, y + 0.105, d / 2 + 0.012, item.ports[i] === "ok" ? "ok" : null);
    }
    led(w / 2 - 0.18, y + 0.06, d / 2 + 0.012, "ok");
    for (let i = 0; i < 9; i++) holes.push(box(0.03, 0.005, 0.5, [-0.4 + i * 0.1, y + h / 2 + 0.002, -0.15]));
    feet(w, d);
  } else if (item.kind === "gateway") {
    // Small router, 20 x 4 x 14 cm: plastic top over a metal base.
    const [w, h, d] = [2, 0.4, 1.4];
    add(at(rounded(w, 0.1, d, 0.012), [0, 0.08, 0]), front(), true);
    add(at(rounded(w - 0.04, h - 0.1, d - 0.04, 0.03), [0, 0.13 + (h - 0.1) / 2, 0]), body(), true);
    for (let i = 0; i < 4; i++) holes.push(box(0.15, 0.1, 0.03, [-0.55 + i * 0.24, 0.08, d / 2 + 0.002]));
    lights.on.push(box(0.5, 0.012, 0.012, [0.55, 0.35, d / 2 - 0.01]));
    led(0.55, 0.1, d / 2 + 0.012, "ok");
    feet(w, d);
  } else {
    // Ceiling access point laid on the board, 16 cm across: flat top, soft shoulder, short rim.
    const profile = [[0, 0.03], [0.7, 0.03], [0.78, 0.06], [0.8, 0.12], [0.78, 0.2], [0.7, 0.26], [0, 0.27]].map(([x, y]) => new THREE.Vector2(x, y));
    add(new THREE.LatheGeometry(profile, 64), std("--hw-ap", 0.32, 0.05), true);
    add(at(new THREE.CylinderGeometry(0.79, 0.79, 0.03, 64), [0, 0.015, 0]), std("--hw-ap-rim", 0.5));
    lights[item.device?.online === false ? "none" : "on"].push(new THREE.RingGeometry(0.08, 0.1, 48).rotateX(-Math.PI / 2).translate(0, 0.272, 0));
  }
  if (holes.length) add(merge(holes), std("--hw-hole", 1));
  for (const [state, token] of [["on", "--ok"], ["down", "--down"], ["none", "--hw-hole"]] as const) {
    if (lights[state].length) add(merge(lights[state]), new THREE.MeshBasicMaterial({ color: color(token) }));
  }
  return group;
}
