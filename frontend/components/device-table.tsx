"use client";

import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { HealthIcon } from "@/components/health";
import { RowMenu } from "@/components/row-menu";
import { Badge, IconTile, Led, Pagination, SkeletonRows, TH } from "@/components/ui";
import { useFeatures } from "@/lib/features";
import { deviceLook, guestLook } from "@/lib/group-icons";
import { ACCESS_LABELS, deviceIp, formatDateTime, ipSortKey, relativeTime } from "@/lib/format";
import { useSettings } from "@/lib/settings-context";
import type { Device, Group } from "@/lib/types";
import { useNarrow } from "@/lib/use-media";

type SortKey = "status" | "name" | "group" | "ip" | "mac" | "vendor" | "seen";
type SortDir = "asc" | "desc";

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: "status", label: "Status" },
  { key: "name", label: "Name" },
  { key: "group", label: "Group" },
  { key: "ip", label: "IP" },
  { key: "mac", label: "MAC" },
  { key: "vendor", label: "Vendor" },
  { key: "seen", label: "Seen" },
];

const text = (value: string | null | undefined) => (value ?? "").toLowerCase();

export function sortDevices(devices: Device[], groups: Group[], key: SortKey, dir: SortDir): Device[] {
  const groupName = (d: Device) => text(groups.find((g) => g.id === d.group_id)?.name);
  const seen = (d: Device) => (d.online ? Number.MAX_SAFE_INTEGER : d.last_seen ? Date.parse(d.last_seen) : 0);
  const compare: Record<SortKey, (a: Device, b: Device) => number> = {
    status: (a, b) => Number(b.online) - Number(a.online),
    name: (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }),
    group: (a, b) => groupName(a).localeCompare(groupName(b)),
    ip: (a, b) => ipSortKey(deviceIp(a)) - ipSortKey(deviceIp(b)),
    mac: (a, b) => text(a.mac).localeCompare(text(b.mac)),
    vendor: (a, b) => {
      if (!a.vendor !== !b.vendor) return a.vendor ? -1 : 1;
      return text(a.vendor).localeCompare(text(b.vendor));
    },
    seen: (a, b) => seen(b) - seen(a),
  };
  const sign = dir === "asc" ? 1 : -1;
  const byIp = compare.ip;
  return [...devices].sort((a, b) => sign * compare[key](a, b) || byIp(a, b));
}
const PAGE_SIZE_KEY = "janus.pageSize";

function storedPageSize(): number {
  try {
    const value = Number(localStorage.getItem(PAGE_SIZE_KEY));
    return [10, 25, 50, 100].includes(value) ? value : 25;
  } catch {
    return 25;
  }
}

export function DeviceTable({
  devices,
  groups,
  paginate = true,
  loading = false,
  onDelete,
}: {
  devices: Device[];
  groups: Group[];
  paginate?: boolean;
  /** First load: placeholder rows keep the table's height so nothing below jumps. */
  loading?: boolean;
  onDelete?: (device: Device) => void;
}) {
  const { settings } = useSettings();
  const guest = guestLook(useFeatures().features);
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir } | null>(null);
  const [pageSize, setPageSize] = useState(25);
  const narrow = useNarrow();
  useEffect(() => setPageSize(storedPageSize()), []);
  const pages = Math.max(1, Math.ceil(devices.length / pageSize));
  useEffect(() => {
    if (page > pages - 1) setPage(pages - 1);
  }, [page, pages]);

  if (loading) return <SkeletonRows rows={8} label="Loading devices" height={narrow ? 60 : 52} />;
  if (devices.length === 0) return <p className="px-5 py-8 text-center text-sm text-text2">No devices match.</p>;
  const ordered = sort ? sortDevices(devices, groups, sort.key, sort.dir) : devices;
  const shown = paginate ? ordered.slice(page * pageSize, (page + 1) * pageSize) : ordered;

  function toggleSort(key: SortKey) {
    setSort((current) => (current?.key === key ? { key, dir: current.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));
    setPage(0);
  }
  const group = (id: number | null) => groups.find((g) => g.id === id);

  function changeSize(size: number) {
    setPageSize(size);
    setPage(0);
    try {
      localStorage.setItem(PAGE_SIZE_KEY, String(size));
    } catch {
      // storage blocked: keep the size for this page only
    }
  }

  const ipOf = (d: Device) => d.static_ip ?? d.last_ip;
  const menu = (d: Device) =>
    onDelete && <RowMenu label={`Actions for ${d.name}`} items={[{ label: `Delete ${d.name}`, danger: true, onSelect: () => onDelete(d) }]} />;

  return (
    <>
      {narrow ? (
        // Phones: one line per device with the IP always in view, the primary data of an IPAM.
        <ul aria-label="Devices" className="border-t border-line">
          {shown.map((d) => {
            const g = group(d.group_id);
            return (
              <li key={d.id} className="grid min-h-[60px] grid-cols-[8px_minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-0.5 border-b border-line py-2 pl-4 pr-2">
                <Led state={d.online ? "on" : "off"} label={d.online ? "Online" : "Offline"} />
                <span className="flex min-w-0 items-center gap-1.5">
                  <Link href={`/devices/${d.id}`} className="block truncate py-0.5 font-medium text-text">
                    {d.name}
                  </Link>
                  <HealthIcon device={d} />
                </span>
                <span className={`whitespace-nowrap text-right font-mono text-[13px] ${d.static_ip ? "text-text" : "text-text2"}`}>{ipOf(d) ?? "no IP"}</span>
                <span className="row-span-2">{menu(d)}</span>
                <span className="col-start-2 truncate text-[13px] text-text2">
                  {g?.name ?? "No group"}
                  {d.access === "lan_only" ? ", LAN only" : d.access === "blocked" ? ", blocked" : ""}
                </span>
                <span className="col-start-3 whitespace-nowrap text-right text-xs text-text2">{d.online ? "now" : relativeTime(d.last_seen)}</span>
              </li>
            );
          })}
        </ul>
      ) : (
      <div className="overflow-x-auto">
        <table className="w-full min-w-[880px] text-sm [&_td]:whitespace-nowrap">
          <thead>
            <tr className="border-y border-line">
              {COLUMNS.map((column) => {
                const active = sort?.key === column.key;
                const Arrow = !active ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
                return (
                  <th
                    key={column.key}
                    scope="col"
                    aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
                    className={`${TH} py-1.5`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSort(column.key)}
                      className={`-mx-1.5 inline-flex h-8 items-center gap-1.5 rounded px-1.5 hover:text-text ${active ? "text-text" : ""}`}
                    >
                      {column.label}
                      <Arrow aria-hidden className={`size-3.5 ${active ? "" : "opacity-50"}`} />
                    </button>
                  </th>
                );
              })}
              {onDelete && (
                <th scope="col" className="sticky right-0 w-12 bg-card px-3 py-2.5">
                  <span className="sr-only">Actions</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {shown.map((d) => {
              const g = group(d.group_id);
              const { Icon } = deviceLook(d, groups, guest);
              return (
                <tr key={d.id} className="border-b border-line transition-colors hover:bg-card2">
                  <td className="px-4 py-2.5">
                    <span className="flex items-center gap-2 text-text2">
                      <Led state={d.online ? "on" : "off"} />
                      {d.online ? "Online" : "Offline"}
                    </span>
                  </td>
                  <td className="px-4 py-2 font-medium">
                    <span className="flex items-center gap-3">
                      <IconTile Icon={Icon} size={28} muted={!d.online} />
                      <span className="flex flex-wrap items-center gap-2">
                        <Link href={`/devices/${d.id}`} className="inline-block py-0.5 text-text hover:underline">
                          {d.name}
                        </Link>
                        <HealthIcon device={d} />
                        {d.private_mac && <Badge tone="accent">private MAC</Badge>}
                        {(d.access === "lan_only" || d.access === "blocked") && (
                          <Badge tone={d.access === "blocked" ? "bad" : "neutral"}>{ACCESS_LABELS[d.access]}</Badge>
                        )}
                      </span>
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-text2">
                    {g ? (
                      <span className="inline-flex items-center gap-2">
                        <span aria-hidden className="size-2 rounded-full" style={{ background: g.color }} />
                        {g.name}
                      </span>
                    ) : (
                      "No group"
                    )}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[13px]">{d.static_ip ?? <span className="text-text2">{d.last_ip ?? "no IP"}</span>}</td>
                  <td className="px-4 py-2.5 font-mono text-[13px] text-text2">{d.mac ?? "no MAC"}</td>
                  <td className="max-w-44 truncate px-4 py-2.5 text-text2" title={d.vendor ?? undefined}>{d.vendor ?? "Unknown"}</td>
                  <td className="px-4 py-2.5 text-[13px] text-text2" title={formatDateTime(d.last_seen, settings.timezone, settings.time_format)}>
                    {d.online ? "now" : relativeTime(d.last_seen)}
                  </td>
                  {onDelete && <td className="sticky right-0 bg-card px-2 py-1 text-right">{menu(d)}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      )}
      {paginate && <Pagination page={page} pageSize={pageSize} total={devices.length} onPage={setPage} onPageSize={changeSize} />}
    </>
  );
}
