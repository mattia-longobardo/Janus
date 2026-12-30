"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { devicesCsv } from "@/components/ip-plan-export";
import { IpGrid, type CellView } from "@/components/ip-grid";
import { Button, Card, Led, Notice, PageHeader, SkeletonRows } from "@/components/ui";
import { useFeatures } from "@/lib/features";
import { PENDING_COLOR, guestLook } from "@/lib/group-icons";
import { blocks, buildCells, guestPool, inPool, ipToInt, parseSubnet, poolUsage, rangeLabel, rangeUsage, type Cell } from "@/lib/ipplan";
import { hasCapability } from "@/lib/provider-status";
import { useSettings } from "@/lib/settings-context";
import type { Device, Group } from "@/lib/types";
import { useResource } from "@/lib/use-resource";

export default function IpPlanPage() {
  const { settings } = useSettings();
  const { features } = useFeatures();
  const net = settings.network;
  const quarantine = hasCapability(features, "dhcp", "quarantine");
  const guestColor = guestLook(features).color;
  // The pool only matters while guests are on; guests are not in /devices, so they come from their own list.
  const pool = features?.guests?.enabled ? guestPool(net) : null;
  const guestsRes = useResource<Device[]>(pool ? "/devices?access=guest" : null);
  const guestUsage = pool ? poolUsage(pool, guestsRes.data ?? []) : null;
  const devicesRes = useResource<Device[]>("/devices");
  const groupsRes = useResource<Group[]>("/groups");
  const devices = useMemo(() => devicesRes.data ?? [], [devicesRes.data]);
  const groups = useMemo(() => groupsRes.data ?? [], [groupsRes.data]);
  const subnet = parseSubnet(net.subnet, net.gateway);
  const pages = blocks(subnet);
  const gatewayPage = Math.max(0, pages.findIndex((b) => b.start <= ipToInt(net.gateway) && ipToInt(net.gateway) <= b.end));
  const [pageChoice, setPage] = useState<number | null>(null);
  const page = Math.min(pageChoice ?? gatewayPage, pages.length - 1);
  const block = pages[page];
  const cells = buildCells(groups, devices, net.gateway, net.subnet, block);
  const [selected, setSelected] = useState<number | null>(null);
  const qPool = quarantine ? { start: net.quarantine_start, end: net.quarantine_end } : null;
  const gateway = ipToInt(net.gateway);
  const inUse = devices.filter((d) => d.static_ip).length;
  const loading = devicesRes.loading || groupsRes.loading;

  function describe(cell: Cell): CellView {
    if (cell.addr === gateway) return { kind: "gateway", label: "gateway" };
    if (cell.reserved) return { kind: "reserved", label: cell.addr === subnet.network ? "network address" : "broadcast address" };
    if (cell.device) return { kind: "used", label: `${cell.device.name}${cell.group ? `, ${cell.group.name}` : ""}`, color: cell.group?.color ?? "#9aa1a8", online: cell.device.online };
    if (cell.group) return { kind: "free", label: `free in ${cell.group.name}`, color: cell.group.color };
    if (inPool(cell.addr, qPool)) return { kind: "quarantine", label: "quarantine pool", color: PENDING_COLOR };
    if (inPool(cell.addr, pool)) return { kind: "guest", label: "guest pool", color: guestColor };
    return { kind: "unassigned", label: "unassigned" };
  }

  const chosen = selected === null ? null : cells.find((c) => c.addr === selected) ?? null;

  function exportCsv() {
    const blob = new Blob([devicesCsv(devices, groups)], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "janus-ip-plan.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  const ranges = [
    ...groups.map((g) => ({ key: `g${g.id}`, name: g.name, color: g.color, start: g.range_start, end: g.range_end, usage: rangeUsage(g, devices), group: g })),
    ...(qPool
      ? [{ key: "q", name: "Quarantine", color: PENDING_COLOR, start: qPool.start, end: qPool.end, group: null,
          usage: { used: devices.filter((d) => d.access === "pending").length, total: ipToInt(qPool.end) - ipToInt(qPool.start) + 1 } }]
      : []),
    ...(pool && guestUsage ? [{ key: "guest", name: "Guests", color: guestColor, start: pool.start, end: pool.end, usage: guestUsage, group: null }] : []),
  ];

  return (
    <>
      <PageHeader
        title="IP plan"
        facts={[
          { label: "Subnet", value: net.subnet, mono: true },
          { label: "In use", value: inUse, mono: true },
          { label: "Ranges", value: "one per group" },
        ]}
        actions={
          <Button onClick={exportCsv} disabled={devices.length === 0}>
            Export
          </Button>
        }
      />
      {devicesRes.error && <Notice tone="error">{devicesRes.error}</Notice>}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card aria-label="Address map" className="hidden min-w-0 p-5 md:block">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-medium">
              Addresses <span className="font-mono text-sm font-normal text-text2">{block.label}</span>
            </h2>
            {pages.length > 1 && (
              <div className="flex items-center gap-2" role="group" aria-label="Address block">
                <button type="button" aria-label="Previous block" disabled={page === 0} onClick={() => setPage(page - 1)}
                  className="flex size-9 items-center justify-center rounded-md border border-line2 disabled:border-dashed disabled:text-muted">
                  <ChevronLeft className="size-4" aria-hidden />
                </button>
                <select aria-label="Show block" value={page} onChange={(e) => setPage(Number(e.target.value))}
                  className="h-9 rounded-md border border-line2 bg-card px-2 font-mono text-[13px]">
                  {pages.map((b, i) => (
                    <option key={b.start} value={i}>
                      {b.label}
                    </option>
                  ))}
                </select>
                <button type="button" aria-label="Next block" disabled={page === pages.length - 1} onClick={() => setPage(page + 1)}
                  className="flex size-9 items-center justify-center rounded-md border border-line2 disabled:border-dashed disabled:text-muted">
                  <ChevronRight className="size-4" aria-hidden />
                </button>
              </div>
            )}
          </div>
          {loading ? (
            <div className="h-[296px] lg:h-[400px]">
              <SkeletonRows rows={6} label="Loading the IP plan" />
            </div>
          ) : (
            <IpGrid label={`Addresses ${block.label}`} cells={cells} describe={describe} selected={selected} onSelect={(c) => setSelected(c.addr)} />
          )}
          <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-text2">
            <li className="flex items-center gap-2"><span className="size-3.5 rounded bg-[color-mix(in_srgb,var(--link)_28%,var(--card))]" />in use</li>
            <li className="flex items-center gap-2"><span className="size-3.5 rounded bg-[color-mix(in_srgb,var(--link)_14%,var(--card))]" />free in a range</li>
            {qPool && <li className="flex items-center gap-2"><span className="size-3.5 rounded" style={{ background: `color-mix(in srgb, ${PENDING_COLOR} 14%, var(--card))` }} />quarantine pool</li>}
            {pool && <li className="flex items-center gap-2"><span className="size-3.5 rounded" style={{ background: `color-mix(in srgb, ${guestColor} 14%, var(--card))` }} />guest pool</li>}
            <li className="flex items-center gap-2"><span className="size-3.5 rounded bg-inv-bg" />gateway</li>
            <li className="flex items-center gap-2"><span className="size-3.5 rounded shadow-[inset_0_0_0_1px_var(--line2)]" />unassigned</li>
          </ul>
        </Card>

        <div className="flex min-w-0 flex-col gap-5">
          <Card className="hidden p-5 md:block" aria-live="polite">
            {chosen ? <Inspector cell={chosen} view={describe(chosen)} /> : <p className="text-sm text-text2">Select an address to see who holds it. Arrow keys move between addresses.</p>}
          </Card>
          <Card className="min-w-0 overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
              <h2 className="text-base font-medium">Ranges</h2>
              <Link href="/groups" className="inline-flex min-h-6 items-center text-[13px] text-text2 underline underline-offset-4 hover:text-text">
                Edit groups
              </Link>
            </div>
            <ul>
              {ranges.map((r) => (
                <li key={r.key} className="grid grid-cols-[10px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 border-b border-line px-5 py-3 last:border-0">
                  <span className="size-2.5 rounded-[3px]" style={{ background: r.color }} />
                  <span className="truncate text-sm font-medium">{r.name}</span>
                  <span className="font-mono text-[13px] text-text2">
                    {r.usage.used}/{r.usage.total}
                  </span>
                  <span className="col-start-2 truncate font-mono text-xs text-text2">{rangeLabel(r.start, r.end)}</span>
                  <span className="col-span-2 col-start-2 h-1 overflow-hidden rounded-sm bg-card2">
                    <span className="block h-full" style={{ width: `${Math.min(100, (100 * r.usage.used) / Math.max(1, r.usage.total))}%`, background: r.color }} />
                  </span>
                  {r.group && <MobileMembers group={r.group} devices={devices} />}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}

function Inspector({ cell, view }: { cell: Cell; view: CellView }) {
  return (
    <div className="flex flex-col gap-3">
      <span className="whitespace-nowrap font-mono text-2xl font-medium">{cell.ip}</span>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
        <dt className="text-text2">Holds</dt>
        <dd className="m-0 min-w-0">
          {cell.device ? (
            <Link href={`/devices/${cell.device.id}`} className="inline-flex min-h-6 items-center gap-2 underline underline-offset-4">
              <Led state={cell.device.online ? "on" : "off"} />
              {cell.device.name}
            </Link>
          ) : (
            view.label
          )}
        </dd>
        <dt className="text-text2">Range</dt>
        <dd className="m-0">{cell.group?.name ?? "none"}</dd>
        {cell.device?.mac && (
          <>
            <dt className="text-text2">MAC</dt>
            <dd className="m-0 whitespace-nowrap font-mono">{cell.device.mac}</dd>
          </>
        )}
      </dl>
    </div>
  );
}

// Below 768 px the grid gives way to a list by range: each range shows the devices that hold an address in it.
function MobileMembers({ group, devices }: { group: Group; devices: Device[] }) {
  const start = ipToInt(group.range_start);
  const end = ipToInt(group.range_end);
  const members = devices
    .filter((d) => d.static_ip && ipToInt(d.static_ip) >= start && ipToInt(d.static_ip) <= end)
    .sort((a, b) => ipToInt(a.static_ip!) - ipToInt(b.static_ip!));
  if (members.length === 0) return null;
  return (
    <ul className="col-span-3 mt-1 flex flex-col md:hidden" aria-label={`Addresses in ${group.name}`}>
      {members.map((d) => (
        <li key={d.id}>
          <Link href={`/devices/${d.id}`} className="grid min-h-11 grid-cols-[8px_minmax(0,1fr)_auto] items-center gap-3 border-t border-line text-sm">
            <Led state={d.online ? "on" : "off"} />
            <span className="truncate">{d.name}</span>
            <span className="whitespace-nowrap font-mono text-[13px]">{d.static_ip}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
