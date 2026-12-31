"use client";

import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import clsx from "clsx";

import { GroupGlyph, Icon } from "@/components/icons";
import { colorProps } from "@/lib/colors";
import { deviceIp } from "@/lib/format";
import { issueSummary } from "@/lib/issues";
import { useT, type T } from "@/lib/i18n";
import type { Look } from "@/lib/look";
import { TIER_H, TIER_W, type Segment, type Wires } from "@/lib/map-layout";
import { stateOf } from "@/lib/status";
import type { Device } from "@/lib/types";

export type DeviceNodeData = { device: Device; look: Look; showIp: boolean; gateway: boolean };
export type BoxNodeData = { label: string; color: string | null; range: string; count: number; pending: boolean };
export type WireNodeData = { wires: Wires };

/** The address in use when it is not the reserved one: that is what is wrong. */
function shownIp(device: Device): { ip: string | null; wrong: boolean } {
  const wrong = device.issues.some((issue) => issue.kind === "ip_mismatch");
  return { ip: wrong ? device.last_ip : deviceIp(device), wrong };
}

export function nodeLabel(device: Device, t: T): string {
  const { ip } = shownIp(device);
  return [`${device.name || t("common.unnamed")} ${ip ?? ""}`.trim(), t(`common.state.${stateOf(device)}`), ip ? "" : t("map.noIp"), issueSummary(device, t)].filter(Boolean).join(", ");
}

function DeviceNode({ data, selected }: NodeProps<Node<DeviceNodeData>>) {
  const t = useT();
  const { device, look, showIp, gateway } = data;
  const { ip, wrong } = shownIp(device);
  return (
    <div className={clsx("mn", gateway && "mn--gw", selected && "is-sel")} data-s={stateOf(device)} data-h={device.health} {...colorProps(look.color)}>
      {/* Edges start here; the uplink is edited in the panel, not by drawing. */}
      <Handle type="target" position={Position.Top} isConnectable={false} />
      {gateway ? <Icon name="target" /> : <GroupGlyph name={look.icon} />}
      <span className="mn__b" aria-hidden="true">
        <b>{device.name || t("common.unnamed")}</b>{" "}
        {showIp && <small className={clsx("num", wrong && "is-wrong")}>{ip ?? "—"}</small>}
      </span>
      {device.health !== "ok" && <Icon name="warning" className="mn__w" />}
      <i />
      <Handle type="source" position={Position.Bottom} isConnectable={false} />
    </div>
  );
}

function ModemNode() {
  const t = useT();
  return <div className="mn mn--gw"><Icon name="modem" /><span className="mn__b"><b>{t("map.modem")}</b></span></div>;
}

function BoxNode({ data }: NodeProps<Node<BoxNodeData>>) {
  return (
    <div className={clsx("mbox", data.pending && "mbox--wait")} {...colorProps(data.color)}>
      <p><i /><b>{data.label}</b><span className="num">{data.range && `${data.range} · `}{data.count}</span></p>
    </div>
  );
}

const path = (segments: Segment[]) => segments.map(([x1, y1, x2, y2]) => `M${x1} ${y1}L${x2} ${y2}`).join("");

function WireNode({ data }: NodeProps<Node<WireNodeData>>) {
  return (
    <svg className="mwires" width="1" height="1" aria-hidden="true">
      <path className="edge" d={path(data.wires.solid)} />
      <path className="edge edge--unset" d={path(data.wires.dashed)} />
    </svg>
  );
}

export const nodeTypes = { device: DeviceNode, box: BoxNode, modem: ModemNode, wires: WireNode };
export const MODEM_SIZE = { width: TIER_W, height: TIER_H };
