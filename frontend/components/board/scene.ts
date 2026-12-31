import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import { BOARD_W, layoutBoard, type BoardLayout } from "@/components/board/layout";
import { buildBoard, isDark, readTokens } from "@/components/board/meshes";
import type { BoardModel } from "@/components/board/model";

export interface Inset { l: number; r: number; t: number; b: number }
export interface BoardOptions {
  canvas: HTMLCanvasElement;
  /** Holds the HTML pins and labels: elements with data-pin, data-hw or data-zone, moved over the scene. */
  overlay: HTMLElement;
  interactive: boolean;
  /** The part of the canvas covered by glass panels: the board stays in the free area. */
  inset: () => Inset;
  colors: () => Record<string, string>;
  /** ?fps: draw every frame (the worst case) and report how fast. */
  onFps?: (text: string) => void;
}
export interface BoardHandle {
  update: (model: BoardModel, group: string | null) => void;
  /** Call it when a panel over the board opens, closes or changes size. */
  refit: () => void;
  dispose: () => void;
}

/** The test context is given back at once: a browser keeps about 16 alive and waits for the garbage collector. */
export function hasWebGL2(): boolean {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return gl !== null;
  } catch {
    return false;
  }
}

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const VIEW = new THREE.Vector3(0.1, 1, 0.78).normalize();

/** The network board. Frames are drawn only when the camera or the content changes: a still board costs nothing. */
export function createBoard(options: BoardOptions): BoardHandle {
  const { canvas, overlay } = options;
  const root = canvas.parentElement ?? overlay;
  const weak = (navigator.hardwareConcurrency || 8) <= 4 || window.innerWidth < 768;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, weak ? 1.25 : 1.5));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = weak ? THREE.PCFSoftShadowMap : THREE.VSMShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04);
  scene.environment = environment.texture;
  room.dispose();
  pmrem.dispose();
  const camera = new THREE.PerspectiveCamera(18, 1, 1, 600);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, {
    enabled: options.interactive, enableDamping: true, dampingFactor: 0.08, enablePan: false, minPolarAngle: 0.3, maxPolarAngle: 1,
    minAzimuthAngle: -0.6, maxAzimuthAngle: 0.6, minDistance: 22, maxDistance: 260,
  });
  const hemi = new THREE.HemisphereLight(0xffffff, 0xb9c4cf, 0.9);
  const sun = new THREE.DirectionalLight(0xfff6ea, 2);
  sun.position.set(-8, 16, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow, { radius: 7, blurSamples: 12, bias: -0.0004 });
  scene.add(hemi, sun);

  let model: BoardModel | null = null;
  let layout: BoardLayout | null = null;
  let content: { group: THREE.Group; dispose: () => void } | null = null;
  let shape = "";
  let group: string | null = null;
  let placed = false;
  const home = { target: new THREE.Vector3(0, 0, 0.4), distance: 54 };

  // --- drawing on demand ---
  let request = 0;
  let dirty = true;
  let flight: ((now: number) => boolean) | null = null;
  const invalidate = () => {
    dirty = true;
    request ||= requestAnimationFrame(frame);
  };
  const fps = { count: 0, since: 0, worst: 0, last: 0 };
  function frame(now: number) {
    request = 0;
    if (document.hidden) return;
    if (options.onFps) measure(now);
    if (flight && !flight(now)) flight = null;
    const moving = controls.update() || flight !== null;
    if (dirty || moving) {
      dirty = false;
      renderer.render(scene, camera);
      placeOverlay();
    }
    if (moving || options.onFps) invalidate();
  }
  function measure(now: number) {
    if (fps.last) fps.worst = Math.max(fps.worst, now - fps.last);
    fps.last = now;
    fps.count += 1;
    if (now - fps.since < 1000) return;
    if (fps.since) options.onFps?.(`${Math.round((fps.count * 1000) / (now - fps.since))} fps · max ${Math.round(fps.worst)} ms`);
    Object.assign(fps, { count: 0, since: now, worst: 0 });
  }

  const point = new THREE.Vector3();
  function placeOverlay() {
    if (!layout) return;
    const { clientWidth: w, clientHeight: h } = root;
    const put = (el: HTMLElement, x: number, y: number, z: number, align: string) => {
      point.set(x, y, z).project(camera);
      el.style.transform = `translate(${((point.x + 1) / 2) * w}px, ${((1 - point.y) / 2) * h}px) ${align}`;
    };
    for (const el of overlay.querySelectorAll<HTMLElement>("[data-pin], [data-hw], [data-zone]")) {
      const { pin, hw, zone } = el.dataset;
      const spot = pin ? layout.pins[pin] : hw ? layout.hardware[hw] : undefined;
      const tray = zone ? layout.trays[zone] : undefined;
      if (tray) put(el, tray.x0 + 0.25, 0.02, tray.z0 + 0.42, "translateY(-50%)");
      else if (spot) put(el, spot.x, pin ? 0.3 : 0, spot.z + (hw ? 1.1 : 0), "translate(-50%, -50%)");
      el.hidden = !tray && !spot;
    }
  }

  // --- content: rebuilt when the board changes shape, colour or theme, not when a device goes online ---
  function rebuild(force = false) {
    if (!model) return;
    layout = layoutBoard(model);
    const next = JSON.stringify([layout.trays, layout.hardware, model.hardware.map((h) => h.ports), options.colors()]);
    if (next !== shape || force) {
      shape = next;
      content?.dispose();
      const dark = isDark();
      hemi.intensity = dark ? 0.35 : 0.9;
      sun.intensity = dark ? 1.15 : 2;
      scene.environmentIntensity = dark ? 0.3 : 0.55;
      const deep = layout.z1 - layout.z0;
      Object.assign(sun.shadow.camera, { left: -11, right: 11, top: deep * 0.75, bottom: -deep * 0.75, near: 1, far: 60 });
      sun.shadow.camera.updateProjectionMatrix();
      sun.target.position.set(0, 0, (layout.z0 + layout.z1) / 2);
      scene.add(sun.target);
      content = buildBoard(model, layout, readTokens(options.colors()));
      scene.add(content.group);
      renderer.shadowMap.needsUpdate = true;
    }
    invalidate();
  }

  // --- camera ---
  function setView(target: THREE.Vector3, distance: number) {
    controls.target.copy(target);
    camera.position.copy(target).addScaledVector(VIEW, distance);
  }
  function view(): [THREE.Vector3, number] {
    const tray = group && layout ? layout.trays[group] : undefined;
    if (!tray) return [home.target, home.distance];
    const wide = Math.max(((tray.x1 - tray.x0) / BOARD_W) * 1.7, 0.6);
    return [new THREE.Vector3((tray.x0 + tray.x1) / 2, 0, (tray.z0 + tray.z1) / 2), Math.max(26, home.distance * Math.min(wide, 1))];
  }
  function go(ms: number) {
    const [target, distance] = view();
    if (reducedMotion() || !ms) {
      flight = null;
      setView(target, distance);
      return invalidate();
    }
    const from = controls.target.clone();
    const far = camera.position.distanceTo(controls.target);
    let start = 0;
    flight = (now) => {
      start ||= now;
      const k = Math.min(1, (now - start) / ms);
      const eased = 1 - (1 - k) ** 3;
      setView(from.clone().lerp(target, eased), far + (distance - far) * eased);
      return k < 1;
    };
    invalidate();
  }
  /** The shortest distance at which the whole board fits in this share of the canvas. */
  function distanceFor(shareX: number, shareY: number): number {
    if (!layout) return 54;
    const probe = new THREE.PerspectiveCamera(camera.fov, camera.aspect, 1, 1000);
    probe.updateProjectionMatrix();
    const corners = [-1, 1].flatMap((side) => [layout!.z0, layout!.z1].flatMap((z) => [0, 0.4].map((y) => [(side * BOARD_W) / 2, y, z] as const)));
    let [near, far] = [20, 400];
    for (let i = 0; i < 14; i++) {
      const distance = (near + far) / 2;
      probe.position.copy(home.target).addScaledVector(VIEW, distance);
      probe.lookAt(home.target);
      probe.updateMatrixWorld();
      const inside = corners.every(([x, y, z]) => {
        point.set(x, y, z).project(probe);
        return Math.abs(point.x) <= shareX && Math.abs(point.y) <= shareY;
      });
      if (inside) far = distance;
      else near = distance;
    }
    return far;
  }
  function fit() {
    const { clientWidth: w, clientHeight: h } = root;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const free = options.inset();
    camera.setViewOffset(w, h, -(free.l - free.r) / 2, -(free.t - free.b) / 2, w, h);
    const fw = Math.max(200, w - free.l - free.r);
    const fh = Math.max(200, h - free.t - free.b);
    home.target.set(0, 0, layout ? (layout.z0 + layout.z1) / 2 : 0.4);
    home.distance = distanceFor((fw / w) * 0.97, (fh / h) * 0.97);
    camera.updateProjectionMatrix();
    invalidate();
  }

  controls.addEventListener("change", invalidate);
  let size = "";
  const resize = new ResizeObserver(() => {
    const now = `${root.clientWidth}x${root.clientHeight}`;
    if (now === size) return;
    const first = !size;
    size = now;
    fit();
    if (placed && !first) go(0);
  });
  resize.observe(root);
  const onTheme = () => rebuild(true);
  const theme = new MutationObserver(onTheme);
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  const scheme = window.matchMedia("(prefers-color-scheme: dark)");
  scheme.addEventListener("change", onTheme);
  document.addEventListener("visibilitychange", invalidate);

  return {
    update(nextModel, nextGroup) {
      const moved = nextGroup !== group;
      model = nextModel;
      group = nextGroup;
      rebuild();
      fit();
      if (!placed) {
        placed = true;
        const [target, distance] = view();
        setView(target, distance + (group || reducedMotion() ? 0 : 12));
        if (!group) go(1200);
      } else if (moved) go(800);
    },
    refit() {
      fit();
      go(400);
    },
    dispose() {
      cancelAnimationFrame(request);
      request = -1;
      resize.disconnect();
      theme.disconnect();
      scheme.removeEventListener("change", onTheme);
      document.removeEventListener("visibilitychange", invalidate);
      controls.dispose();
      content?.dispose();
      environment.dispose();
      sun.shadow.map?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();   // last: the canvas cannot draw again
    },
  };
}
