"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";

import { IpGrid } from "@/components/ip-grid";
import { devicesCsv } from "@/components/ip-plan-export";
import { Button, Card, Notice, PageHeader, inputClass } from "@/components/ui";
import { useFeatures } from "@/lib/features";
import { PENDING_COLOR, guestLook } from "@/lib/group-icons";
import {
  blocks,
  buildCells,
  guestPool,
  inPool,
  ipToInt,
  parseSubnet,
  poolUsage,
  rangeLabel,
  rangeUsage,
  type Cell,
} from "@/lib/ipplan";
import { hasCapability } from "@/lib/provider-status";
import { useSettings } from "@/lib/settings-context";
import type { Device, Group } from "@/lib/types";
import { useResource } from "@/lib/use-resource";

const GATEWAY_COLOR = "#C9CDD0";
const UNASSIGNED: CSSProperties = { background: "transparent", color: "var(--faint)", border: "1px solid var(--line)" };

function solid(color: string): CSSProperties {
  return { background: color, color: "#0E1113", border: `1px solid ${color}` };
}

function tint(color: string): CSSProperties {
  return { background: `${color}22`, color: "var(--text2)", border: `1px solid ${color}66` };
}

export default function IpPlanPage() {
  const { settings } = useSettings();
  const { features } = useFeatures();
  const quarantine = hasCapability(features, "dhcp", "quarantine");
  const guestColor = guestLook(features).color;
  // The pool only matters while guests are on; guests are not in /devices, so they come from their own list.
  const pool = features?.guests?.enabled ? guestPool(settings.network) : null;
  const guestsRes = useResource<Device[]>(pool ? "/devices?access=guest" : null);
  const guestUsage = pool ? poolUsage(pool, guestsRes.data ?? []) : null;
  const devicesRes = useResource<Device[]>("/devices");
  const groupsRes = useResource<Group[]>("/groups");
  const devices = devicesRes.data ?? [];
  const groups = groupsRes.data ?? [];
  const { network } = settings;
  // Any subnet from /16 to /30, one /24 block at a time; the first block shown is the gateway's.
  const subnet = parseSubnet(network.subnet, network.gateway);
  const blockList = blocks(subnet);
  const gateway = ipToInt(network.gateway);
  const [chosen, setChosen] = useState<number | null>(null);
  const block = blockList.find((b) => b.start === chosen) ?? blockList.find((b) => b.start <= gateway && gateway <= b.end) ?? blockList[0];
  const cells = buildCells(groups, devices, network.gateway, network.subnet, block);
  const quarantinePool = { start: network.quarantine_start, end: network.quarantine_end };
  const inQuarantine = (addr: number) => quarantine && inPool(addr, quarantinePool);
  const inUse = devices.filter((d) => d.static_ip).length;

  function cellStyle(cell: Cell): CSSProperties {
    if (cell.addr === gateway) return solid(GATEWAY_COLOR);
    if (cell.reserved) return UNASSIGNED;
    if (cell.device) return solid(cell.group?.color ?? GATEWAY_COLOR);
    if (cell.group) return tint(cell.group.color);
    if (inQuarantine(cell.addr)) return tint(PENDING_COLOR);
    if (inPool(cell.addr, pool)) return tint(guestColor);
    return UNASSIGNED;
  }

  function cellTitle(cell: Cell): string {
    if (cell.addr === gateway) return `${cell.ip} — gateway`;
    if (cell.reserved) return `${cell.ip} — ${cell.addr === subnet.network ? "network" : "broadcast"}`;
    if (cell.device) return `${cell.ip} — ${cell.device.name}`;
    if (cell.group) return `${cell.ip} — free in ${cell.group.name}`;
    if (inQuarantine(cell.addr)) return `${cell.ip} — quarantine pool`;
    if (inPool(cell.addr, pool)) return `${cell.ip} — guest pool`;
    return `${cell.ip} — unassigned`;
  }

  // Reserved addresses by group, for the list that replaces the grid on small screens.
  const byGroup = groups.map((g) => ({
    group: g,
    members: devices
      .filter((d) => d.static_ip && ipToInt(g.range_start) <= ipToInt(d.static_ip) && ipToInt(d.static_ip) <= ipToInt(g.range_end))
      .sort((a, b) => ipToInt(a.static_ip!) - ipToInt(b.static_ip!)),
  }));

  function exportCsv() {
    const blob = new Blob([devicesCsv(devices, groups)], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "janus-ip-plan.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <PageHeader
        title="IP plan"
        subtitle={`${settings.network.subnet} · ${inUse} in use · one range per group`}
        actions={
          <Button onClick={exportCsv} disabled={devices.length === 0}>
            Export
          </Button>
        }
      />
      {devicesRes.error && <Notice tone="error">{devicesRes.error}</Notice>}
      <div className="flex flex-col items-start gap-6 min-[1400px]:flex-row">
        <Card aria-label="Addresses by range" className="w-full p-[22px] md:hidden">
          <h2 className="mb-2 font-display text-[19px] font-bold">Addresses by range</h2>
          <p className="border-b border-row py-[9px] font-mono text-[13px] text-text2">{network.gateway} · gateway</p>
          {byGroup.map(({ group, members }) => (
            <div key={group.id} className="border-b border-row py-[9px]">
              <p className="flex items-center gap-2 text-sm font-medium">
                <span className="size-3 shrink-0 rounded-[3px]" style={{ background: group.color }} aria-hidden />
                {group.name}
                <span className="font-mono text-xs text-faint">{rangeLabel(group.range_start, group.range_end)}</span>
              </p>
              {members.length === 0 ? (
                <p className="mt-1 text-xs text-muted">no reserved address</p>
              ) : (
                <ul className="mt-1">
                  {members.map((d) => (
                    <li key={d.id} className="flex justify-between gap-3 text-[13px]">
                      <span className="min-w-0 truncate">{d.name}</span>
                      <span className="shrink-0 font-mono text-text2">{d.static_ip}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </Card>
        <Card aria-label="Address map" className="hidden max-w-full overflow-x-auto p-[22px] md:block">
          {blockList.length > 1 && (
            <label className="mb-4 flex items-center gap-3 text-sm text-muted">
              Block
              <select
                aria-label="Block"
                className={`${inputClass.replace("w-full ", "")} w-56 font-mono`}
                value={block.start}
                onChange={(e) => setChosen(Number(e.target.value))}
              >
                {blockList.map((b) => (
                  <option key={b.start} value={b.start}>
                    {b.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <IpGrid label={`Addresses ${block.label}`} cells={cells} styleOf={cellStyle} titleOf={cellTitle} />
          <div className="mt-4 flex flex-wrap gap-5 text-xs text-muted">
            <span className="flex items-center gap-1.5">
              <span className="size-3.5 rounded" style={{ background: "#6FB7FF" }} />
              in use
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-3.5 rounded" style={tint("#6FB7FF")} />
              free in range
            </span>
            {quarantine && (
              <span className="flex items-center gap-1.5">
                <span className="size-3.5 rounded" style={tint(PENDING_COLOR)} />
                quarantine pool
              </span>
            )}
            {pool && (
              <span className="flex items-center gap-1.5">
                <span className="size-3.5 rounded" style={tint(guestColor)} />
                guest pool
              </span>
            )}
            <span className="flex items-center gap-1.5">
              <span className="size-3.5 rounded border border-line" />
              unassigned
            </span>
          </div>
        </Card>
        <Card className="flex w-full min-w-0 flex-col p-[22px] min-[1400px]:flex-1">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-display text-[19px] font-bold">Ranges</h2>
            <Link href="/groups" className="inline-flex min-h-6 items-center text-[13px] text-ok underline hover:text-text">
              Edit groups →
            </Link>
          </div>
          {groups.map((g) => {
            const usage = rangeUsage(g, devices);
            return (
              <div key={g.id} className="grid grid-cols-[14px_1fr_auto] items-center gap-3 border-b border-row py-[9px]">
                <span className="size-3 rounded-[3px]" style={{ background: g.color }} />
                <span className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium">{g.name}</span>
                  <span className="font-mono text-xs text-faint">
                    {rangeLabel(g.range_start, g.range_end)}
                  </span>
                </span>
                <span className="font-mono text-[13px] text-text2">
                  {usage.used}/{usage.total}
                </span>
              </div>
            );
          })}
          {quarantine && (
            <div className="grid grid-cols-[14px_1fr_auto] items-center gap-3 py-[9px]">
              <span className="size-3 rounded-[3px]" style={{ background: PENDING_COLOR }} />
              <span className="flex flex-col gap-0.5">
                <span className="text-sm font-medium">Quarantine</span>
                <span className="font-mono text-xs text-faint">
                  {rangeLabel(quarantinePool.start, quarantinePool.end)}
                </span>
              </span>
              <span className="font-mono text-[13px] text-text2">
                {devices.filter((d) => d.access === "pending").length}/{ipToInt(quarantinePool.end) - ipToInt(quarantinePool.start) + 1}
              </span>
            </div>
          )}
          {pool && guestUsage && (
            <div className="grid grid-cols-[14px_1fr_auto] items-center gap-3 py-[9px]">
              <span className="size-3 rounded-[3px]" style={{ background: guestColor }} />
              <span className="flex flex-col gap-0.5">
                <span className="text-sm font-medium">Guests</span>
                <span className="font-mono text-xs text-faint">
                  {rangeLabel(pool.start, pool.end)}
                </span>
              </span>
              <span className="font-mono text-[13px] text-text2">
                {guestUsage.used}/{guestUsage.total}
              </span>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
