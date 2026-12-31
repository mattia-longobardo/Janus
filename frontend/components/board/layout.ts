import type { BoardModel, HardwareKind } from "@/components/board/model";

/** Geometry of the board; 1 unit = 10 cm. The infrastructure strip on top, then rows of trays, one per group. */
export const BOARD_W = 16;
const X0 = -BOARD_W / 2 + 0.5;
const X1 = BOARD_W / 2 - 0.5;
const TOP = -5.9;
export const HARDWARE_Z = -4.3;
const FIRST_ROW = -1.9;
const ROW_D = 4;
const ROW_GAP = 0.6;
const TRAY_GAP = 0.4;
const PIN_GAP = 0.84;
/** Below this distance two pins would be too close to tap one of them (24 px at the usual zoom). */
const PIN_GAP_MIN = 0.74;
/** Rows need more: seen from above at an angle, depth looks shorter. */
const PIN_ROW = 1;
const PIN_TOP = 1.6;

export interface Tray { x0: number; x1: number; z0: number; z1: number; row: number }
export interface Spot { x: number; z: number }
export interface BoardLayout {
  z0: number;
  z1: number;
  trays: Record<string, Tray>;
  /** The groove that runs above each row. */
  bus: number[];
  hardware: Record<string, Spot & { kind: HardwareKind }>;
  /** Where each device sits in its tray; devices that do not fit are counted in `hidden`. */
  pins: Record<string, Spot>;
  hidden: Record<string, number>;
}

function rowsOf<V>(items: V[]): V[][] {
  const rows = items.length <= 3 ? 1 : Math.ceil(items.length / (items.length <= 6 ? 3 : 4));
  const per = Math.ceil(items.length / rows);
  return Array.from({ length: rows }, (_, i) => items.slice(i * per, (i + 1) * per)).filter((r) => r.length > 0);
}

/** Pins of a tray: the usual distance, a little closer when there are many; the rest is only counted. */
function placePins(ids: string[], tray: Tray): { spots: Record<string, Spot>; hidden: number } {
  const w = tray.x1 - tray.x0 - 1.1;
  const rows = Math.floor((tray.z1 - tray.z0 - PIN_TOP - 0.3) / PIN_ROW) + 1;
  const colsAt = (gap: number) => Math.max(1, Math.floor(w / gap) + 1);
  const gap = colsAt(PIN_GAP) * rows >= ids.length ? PIN_GAP : PIN_GAP_MIN;
  const cols = colsAt(gap);
  const shown = ids.slice(0, cols * rows);
  return {
    spots: Object.fromEntries(shown.map((id, i) => [id, { x: tray.x0 + 0.55 + (i % cols) * gap, z: tray.z0 + PIN_TOP + Math.floor(i / cols) * PIN_ROW }])),
    hidden: ids.length - shown.length,
  };
}

export function layoutBoard({ zones, hardware }: BoardModel): BoardLayout {
  const onStrip = new Set(hardware.map((h) => h.key));
  const layout: BoardLayout = { z0: TOP, z1: FIRST_ROW, trays: {}, bus: [], hardware: {}, pins: {}, hidden: {} };
  rowsOf(zones).forEach((row, r) => {
    const z0 = FIRST_ROW + r * (ROW_D + ROW_GAP);
    layout.bus.push(z0 - (r ? 0.3 : 0.45));
    layout.z1 = z0 + ROW_D;
    // Wider trays for bigger groups, but never tiny ones.
    const weights = row.map((z) => Math.min(Math.max(z.members.length, 3), 24) + 2);
    const total = weights.reduce((a, b) => a + b, 0);
    const free = X1 - X0 - TRAY_GAP * (row.length - 1);
    let x = X0;
    row.forEach((zone, i) => {
      const w = (free * weights[i]) / total;
      const tray = { x0: x, x1: x + w, z0, z1: z0 + ROW_D, row: r };
      x += w + TRAY_GAP;
      layout.trays[zone.key] = tray;
      const { spots, hidden } = placePins(zone.members.map((d) => d.id).filter((id) => !onStrip.has(id)), tray);
      Object.assign(layout.pins, spots);
      layout.hidden[zone.key] = hidden;
    });
  });
  layout.z1 += 1.2;
  const step = hardware.length > 1 ? Math.min(3.7, 11.2 / (hardware.length - 1)) : 0;
  hardware.forEach((h, i) => (layout.hardware[h.key] = { kind: h.kind, x: -5.2 + i * step, z: HARDWARE_Z }));
  return layout;
}
