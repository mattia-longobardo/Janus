import type { Edge, Node } from "@xyflow/react";

import { MODEM_SIZE, nodeLabel, type BoxNodeData } from "@/components/map/nodes";
import { visibleIds, type LinkFilter } from "@/components/map/tree";
import type { MapState } from "@/components/map/use-map";
import type { T } from "@/lib/i18n";
import { autoLayout, groupBoxes, groupKey, nodeSize, roleOf, wires, type Box, type Point } from "@/lib/map-layout";
import type { AppSettings, Group } from "@/lib/types";

/** Drawn, not a control: no focus, no role, no drag. xyflow's own English role description goes too. */
const PASSIVE = { draggable: false, selectable: false, focusable: false, connectable: false, domAttributes: { "aria-roledescription": undefined } } as const;
const EDGE = { "aria-roledescription": undefined, "aria-hidden": true } as const;

export type View = { link: LinkFilter; groupId: number | null; showIp: boolean };
/** The quarantine range, only when the DHCP provider has one: otherwise pending devices keep any address. */
type Quarantine = AppSettings["network"] | null;

const octet = (ip: string) => `.${ip.split(".").pop()}`;
const range = (from: string, to: string) => `${octet(from)}–${octet(to)}`;

function boxData(box: Box, count: number, groups: readonly Group[], quarantine: Quarantine, t: T): BoxNodeData {
  if (box.key === "pending") {
    return quarantine
      ? { label: t("common.quarantine"), color: null, range: range(quarantine.quarantine_start, quarantine.quarantine_end), count, pending: true }
      : { label: t("common.access.pending"), color: null, range: "", count, pending: true };
  }
  const group = groups.find((g) => `g${g.id}` === box.key);
  if (!group) return { label: t("common.infrastructure"), color: null, range: "", count, pending: false };
  return { label: group.name, color: group.color, range: range(group.range_start, group.range_end), count, pending: false };
}

/** Nodes and edges for xyflow. With a filter the devices left are laid out again, so the result has no holes. */
export function buildGraph(state: MapState, positions: Record<string, Point>, view: View, canEdit: boolean, quarantine: Quarantine, t: T): { nodes: Node[]; edges: Edge[]; filtered: boolean } {
  const { groups, gatewayIp, topo, up, look } = state;
  const filtered = view.link !== "all" || view.groupId !== null;
  const keep = visibleIds(state.devices, up, topo.role, view);
  const devices = filtered ? state.devices.filter((d) => keep.has(d.id)) : state.devices;
  const links = state.links.filter((l) => devices.some((d) => d.id === l.source_id) && devices.some((d) => d.id === l.target_id));
  const at = filtered ? autoLayout(devices, groups, gatewayIp, links) : positions;
  const boxes = groupBoxes(devices, groups, gatewayIp, at, links);
  // The dotted line says "uplink not set": only for groups where that is true of somebody.
  const unset = new Set(devices.filter((d) => !up.get(d.id)?.link).map(groupKey));
  const wiring = wires(devices, groups, gatewayIp, at, boxes.filter((b) => unset.has(b.key)), links);
  const members = (key: string) => devices.filter((d) => roleOf(d, groups, gatewayIp, topo) === "member" && groupKey(d) === key).length;

  const nodes: Node[] = [
    { id: "wires", type: "wires", position: { x: 0, y: 0 }, data: { wires: wiring }, width: 1, height: 1, zIndex: -2, className: "is-passive", ...PASSIVE },
    ...boxes.map<Node>((box) => ({
      id: `box:${box.key}`, type: "box", position: { x: box.x, y: box.y }, width: box.w, height: box.h, zIndex: -1, className: "is-passive",
      data: boxData(box, members(box.key), groups, quarantine, t), ...PASSIVE,
    })),
    { id: "modem", type: "modem", position: wiring.modem, data: {}, ...MODEM_SIZE, className: "is-passive", ...PASSIVE },
  ];
  for (const d of devices) {
    if (!at[d.id]) continue;
    const role = roleOf(d, groups, gatewayIp, topo);
    const { w, h } = nodeSize(role);
    nodes.push({
      id: d.id, type: "device", position: at[d.id], width: w, height: h, draggable: canEdit && !filtered, connectable: false, deletable: false,
      data: { device: d, look: look(d), showIp: view.showIp, gateway: role === "gateway" },
      ariaRole: "button", ariaLabel: nodeLabel(d, t), domAttributes: PASSIVE.domAttributes,
    });
  }
  const edges = links.filter((l) => !topo.treeLinks.has(l.id)).map<Edge>((l) => ({
    id: `link:${l.id}`, source: l.source_id, target: l.target_id, type: "smoothstep", label: l.label ?? undefined, focusable: false, selectable: false,
    className: l.kind === "wifi" ? "edge edge--wifi" : "edge", ariaRole: "presentation", domAttributes: EDGE,
  }));
  return { nodes, edges, filtered };
}
