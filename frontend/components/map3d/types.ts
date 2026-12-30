// Data the 3D map draws. No three.js here: the page builds it from the API without loading the 3D chunk.
import type { Kind } from "@/components/map3d/kinds";

export type SceneDevice = {
  id: string | null; // null for the gateway placeholder when no device holds the gateway IP
  name: string;
  ip: string | null;
  online: boolean;
  pending: boolean;
  kind: Kind;
  status: string;
  group: string | null;
};

export type SceneGroup = { key: string; name: string; color: string; devices: SceneDevice[] };

export type SceneData = { gateway: SceneDevice; groups: SceneGroup[]; pending: SceneDevice[] };

export type SceneStats = { calls: number; triangles: number; fps: number };

export type SceneOptions = {
  canvas: HTMLCanvasElement;
  context: WebGL2RenderingContext;
  labels: HTMLElement;
  reduced: boolean;
  weak: boolean;
  small: boolean;
  onHover: (device: SceneDevice | null) => void;
  onOpen: (device: SceneDevice) => void;
  onStats: (stats: SceneStats) => void;
  onAutoRotate: (on: boolean) => void;
};

export interface MapScene {
  setData(data: SceneData): void;
  /** Re-read the colour tokens (theme change). */
  refreshTheme(): void;
  /** Keyboard browsing: highlight the device at this index of `devices()`, or none. */
  select(index: number | null): SceneDevice | null;
  devices(): SceneDevice[];
  dispose(): void;
}
