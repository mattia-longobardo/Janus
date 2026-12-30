// The 3D network map: the only module that imports three.js. `map-3d.tsx` loads it with import() when the 3D view
// opens, so the editor and every other page never download it.
//
// Budget (docs/design.md): every part that shares a material is merged into ONE mesh for the whole scene and the status
// squares are instanced, so the draw calls stay near the number of materials (about 20, twice that with shadows)
// whatever the number of devices. DPR max 1.5, 1 and no antialias/shadows on weak devices; the loop stops off screen and
// in a background tab.
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { disposeModelCache, footprint, makeMaterials, parts, rbox, type LedKey, type MaterialKey } from "@/components/map3d/models";
import type { MapScene, SceneData, SceneDevice, SceneOptions } from "@/components/map3d/types";

type Pick = { tri: number; device: SceneDevice };
type Bucket = { geos: THREE.BufferGeometry[]; picks: Pick[]; tris: number };

const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#888888";
const ledOf = (d: SceneDevice): LedKey => (d.pending ? "ledWait" : d.online ? "ledOn" : "ledOff");

// Merging needs the same attributes everywhere: position + normal (+ colour for the plates), no index.
function prepared(source: THREE.BufferGeometry, matrix: THREE.Matrix4): THREE.BufferGeometry {
  const g = source.index ? source.toNonIndexed() : source.clone();
  for (const name of Object.keys(g.attributes)) if (name !== "position" && name !== "normal") g.deleteAttribute(name);
  g.applyMatrix4(matrix);
  return g;
}

export function createMapScene(opts: SceneOptions): MapScene {
  const { canvas, context, labels, reduced, weak, small } = opts;
  const renderer = new THREE.WebGLRenderer({ canvas, context, antialias: !weak, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, weak ? 1 : 1.5));
  // Khronos PBR Neutral keeps product colours true; ACES shifts hues and adds contrast.
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = !weak;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  // One soft studio environment for reflections, plus one key light for the shadows.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const envTexture = pmrem.fromScene(room, 0.04).texture;
  room.dispose?.();
  scene.environment = envTexture;
  const key = new THREE.DirectionalLight(0xfff6ea, 2.2);
  key.position.set(12, 14, 7);
  key.castShadow = !weak;
  const map = small ? 1024 : 2048;
  key.shadow.mapSize.set(map, map);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 4;
  scene.add(key, key.target);

  const floorMat = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const M = makeMaterials({ link: css("--link"), accent: css("--accent") });
  const plateMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const ringMat = new THREE.MeshBasicMaterial({ color: css("--accent"), side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.86, 40), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.visible = false;
  scene.add(ring);
  const statusGeo = new THREE.BoxGeometry(0.22, 0.012, 0.22);

  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 300);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: true, maxPolarAngle: 1.3, autoRotate: !reduced, autoRotateSpeed: 0.35 });
  opts.onAutoRotate(controls.autoRotate);
  const stopRotate = () => {
    if (!controls.autoRotate) return;
    controls.autoRotate = false;
    opts.onAutoRotate(false);
  };
  controls.addEventListener("start", stopRotate);

  let content = new THREE.Group();
  scene.add(content);
  let pickMeshes: { mesh: THREE.Mesh; picks: Pick[] }[] = [];
  let centers = new Map<SceneDevice, { at: THREE.Vector3; r: number }>();
  let order: SceneDevice[] = [];
  let anchors: { el: HTMLElement; at: THREE.Vector3 }[] = [];
  let last: SceneData | null = null;
  let framed = false;

  function applyTheme() {
    const card = new THREE.Color(css("--card"));
    scene.background = card;
    scene.fog = new THREE.Fog(card, 40, 95);
    floorMat.color.set(css("--card2"));
    const dark = document.documentElement.dataset.theme === "dark" ||
      (document.documentElement.dataset.theme !== "light" && window.matchMedia?.("(prefers-color-scheme: dark)").matches);
    renderer.toneMappingExposure = dark ? 0.9 : 1.0;
    scene.environmentIntensity = dark ? 0.55 : 0.8;
    key.intensity = dark ? 1.6 : 2.2;
    M.ledOn.emissive.set(css("--link"));
    M.ledWait.emissive.set(css("--accent"));
    ringMat.color.set(css("--accent"));
    return dark;
  }

  function clearContent() {
    content.traverse((o) => {
      if (o instanceof THREE.Mesh && o.geometry !== statusGeo) o.geometry.dispose();
      if (o instanceof THREE.InstancedMesh) o.dispose();
    });
    scene.remove(content);
    for (const a of anchors) a.el.remove();
    anchors = [];
    content = new THREE.Group();
    scene.add(content);
  }

  function build(data: SceneData) {
    clearContent();
    const dark = applyTheme();
    const buckets = new Map<MaterialKey, Bucket>();
    const plates: THREE.BufferGeometry[] = [];
    const cables: THREE.BufferGeometry[] = [];
    const squares: Record<LedKey, THREE.Matrix4[]> = { ledOn: [], ledOff: [], ledWait: [] };
    centers = new Map();
    order = [];
    const tmp = new THREE.Object3D();

    const addDevice = (d: SceneDevice, world: THREE.Matrix4, statusAt: THREE.Matrix4 | null) => {
      for (const p of parts(d.kind, ledOf(d))) {
        const bucket = buckets.get(p.m) ?? buckets.set(p.m, { geos: [], picks: [], tris: 0 }).get(p.m)!;
        const g = prepared(p.g, new THREE.Matrix4().multiplyMatrices(world, p.matrix));
        bucket.picks.push({ tri: bucket.tris, device: d });
        bucket.tris += g.attributes.position.count / 3;
        bucket.geos.push(g);
      }
      if (statusAt) squares[ledOf(d)].push(statusAt);
      centers.set(d, { at: new THREE.Vector3().setFromMatrixPosition(world), r: footprint(d.kind) / 2 + 0.25 });
      order.push(d);
    };
    const label = (text: string, at: THREE.Vector3) => {
      const el = document.createElement("span");
      el.className = "map3d-label";
      el.textContent = text;
      labels.appendChild(el);
      anchors.push({ el, at });
    };

    // The gate: concrete pillars and a lintel, the gateway router between them.
    const concrete = (w: number, h: number, d: number, x: number, y: number) =>
      addStatic("concrete", rbox(w, h, d, 0.06), new THREE.Matrix4().makeTranslation(x, y, 0));
    function addStatic(m: MaterialKey, g: THREE.BufferGeometry, matrix: THREE.Matrix4) {
      const bucket = buckets.get(m) ?? buckets.set(m, { geos: [], picks: [], tris: 0 }).get(m)!;
      const pg = prepared(g, matrix);
      bucket.picks.push({ tri: bucket.tris, device: data.gateway });
      bucket.tris += pg.attributes.position.count / 3;
      bucket.geos.push(pg);
    }
    concrete(0.7, 3.4, 0.7, -1.6, 1.7);
    concrete(0.7, 3.4, 0.7, 1.6, 1.7);
    concrete(4.0, 0.5, 0.8, 0, 3.65);
    addDevice(data.gateway, new THREE.Matrix4(), new THREE.Matrix4().makeTranslation(0, 0.01, 0.8));
    label("Gateway", new THREE.Vector3(0, 4.2, 0));

    // Group plates on an arc behind the gate; devices packed in rows by their real footprint.
    const groups = data.groups.filter((g) => g.devices.length > 0);
    const R = Math.max(9.2, groups.length * 1.9);
    const spread = Math.PI * (groups.length > 1 ? 1.16 : 0);
    const hub = new THREE.Vector3(0, 0.05, -0.5);
    groups.forEach((g, gi) => {
      const a = -Math.PI * 0.08 + (groups.length > 1 ? (gi * spread) / (groups.length - 1) : Math.PI / 2 + Math.PI * 0.08);
      const cx = Math.cos(a) * R;
      const cz = -Math.sin(a) * R + 1;
      const rows: SceneDevice[][] = [[]];
      let w = 0;
      for (const d of g.devices) {
        const f = footprint(d.kind) + 0.5;
        if (w + f > 5.2 && rows[rows.length - 1].length) {
          rows.push([]);
          w = 0;
        }
        rows[rows.length - 1].push(d);
        w += f;
      }
      const pw = Math.max(...rows.map((r) => r.reduce((s, d) => s + footprint(d.kind) + 0.5, 0))) + 0.5;
      const pd = rows.length * 2 + 0.4;
      tmp.position.set(cx, 0, cz);
      tmp.lookAt(0, 0, 0);
      tmp.updateMatrix();
      const holder = tmp.matrix.clone();
      // The plate: the group colour mixed into the floor, so it reads as a tinted mat, not a block of paint.
      const plate = prepared(rbox(pw, 0.12, pd, 0.05), new THREE.Matrix4().multiplyMatrices(holder, new THREE.Matrix4().makeTranslation(0, 0.06, 0)));
      const colour = new THREE.Color(g.color).lerp(new THREE.Color(css("--card2")), dark ? 0.62 : 0.4);
      const n = plate.attributes.position.count;
      const colours = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) colour.toArray(colours, i * 3);
      plate.setAttribute("color", new THREE.BufferAttribute(colours, 3));
      plates.push(plate);
      rows.forEach((r, ri) => {
        let x = -pw / 2 + 0.5;
        for (const d of r) {
          const f = footprint(d.kind);
          const z = -pd / 2 + 1.2 + ri * 2;
          const world = new THREE.Matrix4().multiplyMatrices(holder, new THREE.Matrix4().makeTranslation(x + f / 2, 0.12, z));
          // Status as a port LED set into the plate, readable from any distance.
          const status = new THREE.Matrix4().multiplyMatrices(holder, new THREE.Matrix4().makeTranslation(x + f / 2, 0.125, z + 0.75));
          addDevice(d, world, status);
          x += f + 0.5;
        }
      });
      const dir = new THREE.Vector3(cx, 0, cz).normalize();
      label(g.name, new THREE.Vector3(cx, 0.2, cz).addScaledVector(dir, -(pd / 2 + 0.6)));
      // A patch cable from the gateway to the plate, lying on the floor.
      const end = new THREE.Vector3(cx, 0.05, cz).addScaledVector(dir, -(pd / 2));
      const mid = hub.clone().lerp(end, 0.5).add(new THREE.Vector3(0.6 * Math.sin(gi), 0, 0.6 * Math.cos(gi)));
      cables.push(prepared(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([hub, mid, end]), 32, 0.045, 6), new THREE.Matrix4()));
    });

    // Devices waiting at the gate, in front of it, with a blinking amber LED.
    const perRow = small ? 5 : 7;
    data.pending.forEach((d, i) => {
      const row = Math.floor(i / perRow);
      const inRow = Math.min(perRow, data.pending.length - row * perRow);
      const x = (i % perRow - (inRow - 1) / 2) * 1.8;
      const z = 3.6 + row * 1.9;
      tmp.position.set(x, 0, z);
      tmp.rotation.set(0, -x * 0.06, 0);
      tmp.updateMatrix();
      addDevice(d, tmp.matrix.clone(), new THREE.Matrix4().makeTranslation(x, 0.01, z + 0.75));
    });
    if (data.pending.length) label("At the gate", new THREE.Vector3(0, 0.2, 3.6 + Math.ceil(data.pending.length / perRow) * 1.9));

    pickMeshes = [];
    for (const [m, bucket] of buckets) {
      const merged = mergeGeometries(bucket.geos);
      for (const g of bucket.geos) g.dispose();
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, M[m]);
      mesh.castShadow = !m.startsWith("led");
      mesh.receiveShadow = true;
      content.add(mesh);
      pickMeshes.push({ mesh, picks: bucket.picks });
    }
    if (plates.length) {
      const merged = mergeGeometries(plates);
      plates.forEach((g) => g.dispose());
      const mesh = new THREE.Mesh(merged, plateMat);
      mesh.receiveShadow = true;
      content.add(mesh);
    }
    if (cables.length) {
      const merged = mergeGeometries(cables);
      cables.forEach((g) => g.dispose());
      const mesh = new THREE.Mesh(merged, M.rubber);
      mesh.castShadow = true;
      content.add(mesh);
    }
    // Status squares: one instanced mesh per state, so any number of squares costs 3 draw calls.
    for (const k of Object.keys(squares) as LedKey[]) {
      if (!squares[k].length) continue;
      const inst = new THREE.InstancedMesh(statusGeo, M[k], squares[k].length);
      squares[k].forEach((mat, i) => inst.setMatrixAt(i, mat));
      content.add(inst);
    }

    // Frame the content once; later rebuilds (15 s refresh) keep the user's view.
    const bounds = new THREE.Box3().setFromObject(content);
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    const radius = Math.max(size.x, size.z) / 2 + 2;
    Object.assign(key.shadow.camera, { left: -radius, right: radius, top: radius, bottom: -radius, near: 1, far: 80 });
    key.position.set(center.x + 12, 16, center.z + 9);
    key.target.position.copy(center);
    key.shadow.camera.updateProjectionMatrix();
    controls.minDistance = 6;
    controls.maxDistance = radius * 5;
    if (!framed) {
      framed = true;
      controls.target.set(center.x, 0.5, center.z);
      // Fit the whole floor in the narrower of the two fields of view (portrait phones are narrow).
      const vfov = THREE.MathUtils.degToRad(camera.fov);
      const hfov = 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect);
      const dist = (radius / Math.sin(Math.min(vfov, hfov) / 2)) * (small ? 0.85 : 0.8);
      const dir = small ? new THREE.Vector3(0.35, 1.05, 0.95) : new THREE.Vector3(0.62, 0.55, 0.78);
      camera.position.copy(controls.target).addScaledVector(dir.normalize(), dist);
      controls.update();
    }
  }

  // Picking and keyboard selection.
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pointerMoved = false;
  let hovered: SceneDevice | null = null;
  let selected: SceneDevice | null = null;

  function pickAt(): SceneDevice | null {
    ray.setFromCamera(pointer, camera);
    const hit = ray.intersectObjects(pickMeshes.map((p) => p.mesh), false)[0];
    if (!hit || hit.faceIndex == null) return null;
    const entry = pickMeshes.find((p) => p.mesh === hit.object);
    if (!entry) return null;
    let found: SceneDevice | null = null;
    for (const p of entry.picks) {
      if (p.tri > hit.faceIndex) break;
      found = p.device;
    }
    return found;
  }
  function mark(device: SceneDevice | null) {
    const c = device && centers.get(device);
    ring.visible = Boolean(c);
    if (c) {
      ring.position.set(c.at.x, c.at.y + 0.02, c.at.z);
      ring.scale.setScalar(c.r / 0.8);
    }
  }
  const onMove = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    pointerMoved = true;
  };
  let down: { x: number; y: number } | null = null;
  const onDown = (e: PointerEvent) => (down = { x: e.clientX, y: e.clientY });
  const onUp = (e: PointerEvent) => {
    // A click, not the end of a drag, opens the device.
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
    onMove(e);
    const d = pickAt();
    if (d?.id) opts.onOpen(d);
  };
  const onLeave = () => {
    hovered = null;
    mark(selected);
    opts.onHover(selected);
    canvas.style.cursor = "";
  };
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointerleave", onLeave);
  canvas.addEventListener("wheel", stopRotate, { passive: true });

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < 600 ? 58 : 36;
    camera.updateProjectionMatrix();
  }
  const resizer = new ResizeObserver(resize);
  resizer.observe(canvas);
  resize();

  // Render only while visible: stop off screen and in a background tab.
  let onScreen = true;
  const seen = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    sync();
  });
  seen.observe(canvas);
  const timer = new THREE.Timer();
  let frames = 0;
  let windowStart = performance.now();
  let running = false;
  function frame() {
    timer.update();
    const t = timer.getElapsed();
    if (!reduced) M.ledWait.emissiveIntensity = Math.sin(t * 3.2) > -0.4 ? 2.4 : 0.3;
    if (pointerMoved) {
      pointerMoved = false;
      const d = pickAt();
      if (d !== hovered) {
        hovered = d;
        mark(d ?? selected);
        opts.onHover(d ?? selected);
        canvas.style.cursor = d?.id ? "pointer" : "";
      }
    }
    controls.update();
    renderer.render(scene, camera);
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    const q = new THREE.Vector3();
    for (const { el, at } of anchors) {
      q.copy(at).project(camera);
      el.style.transform = `translate(${((q.x + 1) / 2) * W}px, ${((1 - q.y) / 2) * H}px) translate(-50%, 0)`;
      el.style.opacity = q.z < 1 ? "1" : "0";
    }
    frames++;
    const now = performance.now();
    if (now - windowStart >= 1000) {
      opts.onStats({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, fps: Math.round((frames * 1000) / (now - windowStart)) });
      frames = 0;
      windowStart = now;
    }
  }
  function sync() {
    const should = onScreen && !document.hidden;
    if (should === running) return;
    running = should;
    timer.reset();
    frames = 0;
    windowStart = performance.now();
    renderer.setAnimationLoop(should ? frame : null);
  }
  const onVisibility = () => sync();
  document.addEventListener("visibilitychange", onVisibility);
  timer.connect?.(document);

  return {
    setData(data) {
      last = data;
      const keep = selected?.id;
      build(data);
      selected = (keep && order.find((d) => d.id === keep)) || null;
      mark(hovered ?? selected);
      sync();
    },
    refreshTheme() {
      if (last) build(last);
    },
    select(index) {
      selected = index === null ? null : (order[index] ?? null);
      mark(selected);
      return selected;
    },
    devices: () => order,
    dispose() {
      renderer.setAnimationLoop(null);
      document.removeEventListener("visibilitychange", onVisibility);
      timer.dispose?.();
      seen.disconnect();
      resizer.disconnect();
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("wheel", stopRotate);
      controls.dispose();
      clearContent();
      scene.remove(content);
      floor.geometry.dispose();
      ring.geometry.dispose();
      statusGeo.dispose();
      for (const m of [...Object.values(M), floorMat, plateMat, ringMat]) m.dispose();
      disposeModelCache();
      envTexture.dispose();
      pmrem.dispose();
      renderer.renderLists.dispose();
      renderer.dispose();
    },
  };
}
