// Procedural device models for the 3D map (part of the lazily loaded three.js chunk).
// Rules from the Khronos real-time asset guidelines: real proportions (1 unit = 10 cm, tiny devices raised to a readable
// minimum), small bevels so edges catch the light, PBR materials under one environment. Parts are returned as
// geometry + material key + local matrix; the scene merges every part that shares a material into one mesh.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

import type { Kind } from "@/components/map3d/kinds";

export type LedKey = "ledOn" | "ledOff" | "ledWait";
export type MaterialKey =
  | "graphite" | "white" | "alu" | "darkAlu" | "glass" | "port" | "rubber" | "fabric" | "pcb" | "concrete" | "frosted" | "warm"
  | LedKey;

export type Palette = { link: string; accent: string };

export function makeMaterials(palette: Palette): Record<MaterialKey, THREE.MeshStandardMaterial> {
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
  return {
    graphite: std({ color: 0x2b2f34, roughness: 0.55, metalness: 0.1 }),
    white: std({ color: 0xe8eaec, roughness: 0.45, metalness: 0 }),
    alu: std({ color: 0xb8bdc3, roughness: 0.3, metalness: 0.9 }),
    darkAlu: std({ color: 0x4a5057, roughness: 0.35, metalness: 0.85 }),
    // Screens: dark glass with a clear coat, so they catch the environment like a real panel.
    glass: new THREE.MeshPhysicalMaterial({ color: 0x07090b, roughness: 0.06, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05 }),
    port: std({ color: 0x0b0d0f, roughness: 0.8 }),
    rubber: std({ color: 0x1b1d20, roughness: 0.9 }),
    fabric: std({ color: 0x3a3f45, roughness: 1 }),
    pcb: std({ color: 0x1f5c3a, roughness: 0.6 }),
    concrete: std({ color: 0x8e9398, roughness: 0.85 }),
    frosted: new THREE.MeshPhysicalMaterial({ color: 0xf4efe6, roughness: 0.35, sheen: 0.4 }),
    warm: std({ color: 0xfff1d6, emissive: 0xffd9a0, emissiveIntensity: 0.9, roughness: 0.4 }),
    ledOn: std({ color: 0x000000, emissive: new THREE.Color(palette.link), emissiveIntensity: 2.4 }),
    ledOff: std({ color: 0x24282c, roughness: 0.5 }),
    ledWait: std({ color: 0x000000, emissive: new THREE.Color(palette.accent), emissiveIntensity: 2.4 }),
  };
}

// Shared base geometries: every device of a kind reuses them; the scene clones them only when it merges.
const cache = new Map<string, THREE.BufferGeometry>();
function geo(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = cache.get(key);
  if (!g) cache.set(key, (g = make()));
  return g;
}
export const rbox = (w: number, h: number, d: number, r = 0.04) =>
  geo(`rb${w}|${h}|${d}|${r}`, () => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2)));
const box = (w: number, h: number, d: number) => geo(`b${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d));
const cyl = (r1: number, r2: number, h: number, s = 24) => geo(`c${r1}|${r2}|${h}|${s}`, () => new THREE.CylinderGeometry(r1, r2, h, s));
const sph = (r: number) => geo(`s${r}`, () => new THREE.SphereGeometry(r, 24, 12));

export function disposeModelCache() {
  for (const g of cache.values()) g.dispose();
  cache.clear();
}

export type Part = { g: THREE.BufferGeometry; m: MaterialKey; matrix: THREE.Matrix4 };

const euler = new THREE.Euler();
const quat = new THREE.Quaternion();
const one = new THREE.Vector3(1, 1, 1);
function P(g: THREE.BufferGeometry, m: MaterialKey, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): Part {
  quat.setFromEuler(euler.set(rx, ry, rz));
  return { g, m, matrix: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), quat, one) };
}

export function parts(kind: Kind, led: LedKey): Part[] {
  switch (kind) {
    case "switch": {
      const out = [P(rbox(2.4, 0.32, 1.1, 0.03), "darkAlu", 0, 0.16, 0)];
      for (let i = 0; i < 8; i++)
        out.push(P(box(0.16, 0.12, 0.02), "port", -0.9 + i * 0.22, 0.17, 0.555), P(box(0.05, 0.03, 0.02), i % 3 ? led : "ledOff", -0.9 + i * 0.22, 0.27, 0.555));
      return out;
    }
    case "router":
      return [
        P(rbox(1.5, 0.26, 1.0, 0.08), "white", 0, 0.13, 0),
        P(box(0.05, 0.03, 0.02), led, 0, 0.16, 0.505),
        ...[-0.55, 0, 0.55].map((x, i) => P(cyl(0.035, 0.03, 0.9, 10), "graphite", x, 0.7, -0.45, -0.15, 0, (i - 1) * 0.25)),
      ];
    case "server":
      return [
        P(rbox(0.8, 1.6, 1.4, 0.04), "graphite", 0, 0.8, 0),
        P(box(0.62, 1.3, 0.02), "darkAlu", 0, 0.82, 0.705),
        ...[0, 1, 2, 3, 4].map((i) => P(box(0.5, 0.04, 0.02), "port", 0, 0.4 + i * 0.22, 0.72)),
        P(box(0.06, 0.06, 0.02), led, 0.22, 1.42, 0.72),
      ];
    case "nas":
      return [
        P(rbox(1.0, 1.0, 1.2, 0.06), "graphite", 0, 0.5, 0),
        ...[-0.22, 0.22].map((x) => P(rbox(0.38, 0.8, 0.04, 0.02), "darkAlu", x, 0.5, 0.6)),
        P(box(0.05, 0.05, 0.02), led, 0.22, 0.88, 0.63),
        P(box(0.05, 0.05, 0.02), led, -0.22, 0.88, 0.63),
      ];
    case "sbc":
      return [P(rbox(0.9, 0.28, 0.62, 0.06), "white", 0, 0.14, 0), P(box(0.7, 0.02, 0.5), "pcb", 0, 0.29, 0), P(box(0.05, 0.04, 0.02), led, 0.3, 0.14, 0.315)];
    case "laptop":
      return [
        P(rbox(1.4, 0.07, 1.0, 0.03), "alu", 0, 0.035, 0),
        P(box(1.1, 0.005, 0.38), "port", 0, 0.072, -0.12),
        P(rbox(1.4, 0.95, 0.045, 0.03), "alu", 0, 0.5, -0.66, -0.3),
        P(box(1.3, 0.86, 0.005), "glass", 0, 0.5, -0.633, -0.3),
        P(box(0.04, 0.02, 0.02), led, 0.62, 0.04, 0.505),
      ];
    case "phone":
      return [
        P(rbox(0.6, 0.12, 0.5, 0.05), "rubber", 0, 0.06, 0),
        P(rbox(0.44, 0.88, 0.05, 0.06), "graphite", 0, 0.55, -0.02, -0.22),
        P(box(0.4, 0.82, 0.005), "glass", 0, 0.555, 0.008, -0.22),
        P(box(0.05, 0.03, 0.02), led, 0.2, 0.08, 0.255),
      ];
    case "tablet":
      return [
        P(rbox(0.9, 0.12, 0.5, 0.05), "rubber", 0, 0.06, 0),
        P(rbox(1.0, 0.7, 0.05, 0.05), "alu", 0, 0.45, -0.02, -0.22),
        P(box(0.92, 0.62, 0.005), "glass", 0, 0.455, 0.008, -0.22),
        P(box(0.05, 0.03, 0.02), led, 0.35, 0.08, 0.255),
      ];
    case "tv":
      return [
        P(rbox(0.9, 0.04, 0.5, 0.02), "darkAlu", 0, 0.02, 0),
        P(box(0.12, 0.4, 0.06), "darkAlu", 0, 0.24, -0.08),
        P(rbox(2.0, 1.15, 0.08, 0.02), "graphite", 0, 0.98, 0),
        P(box(1.94, 1.09, 0.005), "glass", 0, 0.98, 0.043),
        P(box(0.05, 0.02, 0.02), led, 0.85, 0.43, 0.05),
      ];
    case "cast":
      return [P(cyl(0.3, 0.3, 0.1), "white", 0, 0.05, 0), P(cyl(0.05, 0.05, 0.02, 12), led, 0, 0.105, 0.15)];
    case "soundbar":
      return [P(rbox(2.0, 0.22, 0.36, 0.08), "fabric", 0, 0.11, 0), P(box(1.9, 0.01, 0.2), "darkAlu", 0, 0.225, 0), P(box(0.05, 0.03, 0.02), led, 0.8, 0.12, 0.185)];
    case "plug":
      return [
        P(rbox(0.55, 0.55, 0.36, 0.1), "white", 0, 0.275, 0),
        ...[-0.1, 0.1].map((x) => P(cyl(0.035, 0.035, 0.03, 10), "port", x, 0.3, 0.18, Math.PI / 2)),
        P(box(0.05, 0.03, 0.02), led, 0, 0.46, 0.18),
      ];
    case "thermostat":
      return [
        P(rbox(0.3, 0.12, 0.3, 0.04), "white", 0, 0.06, 0),
        P(cyl(0.38, 0.38, 0.12), "alu", 0, 0.5, 0, Math.PI / 2 - 0.15),
        P(cyl(0.3, 0.3, 0.02), "glass", 0, 0.5, 0.06, Math.PI / 2 - 0.15),
        P(cyl(0.05, 0.05, 0.02, 12), led, 0, 0.5, 0.075, Math.PI / 2 - 0.15),
      ];
    case "camera":
      return [
        P(rbox(0.3, 0.06, 0.3, 0.02), "white", 0, 0.03, 0),
        P(cyl(0.035, 0.035, 0.45, 10), "white", 0, 0.28, 0),
        P(cyl(0.18, 0.18, 0.55), "white", 0, 0.55, 0.12, Math.PI / 2 - 0.2),
        P(cyl(0.12, 0.12, 0.02), "glass", 0, 0.5, 0.4, Math.PI / 2 - 0.2),
        P(cyl(0.025, 0.025, 0.02, 10), led, 0.12, 0.58, 0.38, Math.PI / 2 - 0.2),
      ];
    case "doorbell":
      return [
        P(rbox(0.36, 0.95, 0.14, 0.12), "graphite", 0, 0.475, 0),
        P(cyl(0.09, 0.09, 0.02), "glass", 0, 0.75, 0.075, Math.PI / 2),
        P(cyl(0.11, 0.11, 0.02), led, 0, 0.28, 0.072, Math.PI / 2),
      ];
    case "vacuum":
      return [P(cyl(0.62, 0.62, 0.16, 40), "graphite", 0, 0.08, 0), P(cyl(0.2, 0.2, 0.07), "darkAlu", 0, 0.195, -0.15), P(box(0.12, 0.02, 0.04), led, 0, 0.165, 0.3)];
    case "bulb":
      return [P(cyl(0.12, 0.1, 0.22), "alu", 0, 0.11, 0), P(sph(0.3), led === "ledOn" ? "warm" : "frosted", 0, 0.48, 0), P(box(0.04, 0.02, 0.02), led, 0, 0.04, 0.125)];
    default:
      return [P(rbox(0.7, 0.45, 0.7, 0.08), "graphite", 0, 0.225, 0), P(box(0.06, 0.04, 0.02), led, 0, 0.25, 0.355)];
  }
}

const FOOTPRINT: Partial<Record<Kind, number>> = { switch: 2.4, tv: 2.0, soundbar: 2.0, router: 1.5, laptop: 1.4, server: 1.4, nas: 1.2, vacuum: 1.3 };

/** Width in units, used to pack devices in rows on their group plate. */
export const footprint = (kind: Kind) => FOOTPRINT[kind] ?? 1.0;
