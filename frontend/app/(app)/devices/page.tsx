"use client";

import { FileSpreadsheet, Search } from "lucide-react";
import { useMemo, useState } from "react";

import { DeviceTable } from "@/components/device-table";
import { Chip, Notice, PageHeader, inputClass } from "@/components/ui";
import { errorText } from "@/lib/api";
import { deleteDevice } from "@/lib/delete-device";
import { filterDevices } from "@/lib/filter";
import { ACCESS_LABELS } from "@/lib/format";
import type { Access, Device, Group } from "@/lib/types";
import { useResource } from "@/lib/use-resource";

export default function DevicesPage() {
  const devicesRes = useResource<Device[]>("/devices", { refreshMs: 15_000 });
  const groupsRes = useResource<Group[]>("/groups");
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string }>();

  async function remove(device: Device) {
    try {
      if (!(await deleteDevice(device))) return;
      setNotice({ tone: "success", text: `${device.name} deleted.` });
      await devicesRes.reload();
    } catch (err) {
      setNotice({ tone: "error", text: errorText(err) });
    }
  }
  const [groupId, setGroupId] = useState<number | "all" | "issues">("all");
  const [access, setAccess] = useState<Access | "all">("all");
  const groups = useMemo(() => groupsRes.data ?? [], [groupsRes.data]);
  const devices = useMemo(() => devicesRes.data ?? [], [devicesRes.data]);
  const base = useMemo(() => filterDevices(devices, { query, groupId: "all", access }), [devices, query, access]);
  const attention = base.filter((d) => d.health !== "ok");
  const shown = groupId === "all" ? base : groupId === "issues" ? attention : base.filter((d) => d.group_id === groupId);
  const chips = groups.map((g) => ({ group: g, count: base.filter((d) => d.group_id === g.id).length })).filter((c) => c.count > 0);
  const online = devices.filter((d) => d.online).length;
  const exportParams = new URLSearchParams();
  if (typeof groupId === "number") exportParams.set("group_id", String(groupId));
  if (access !== "all") exportParams.set("access", access);
  const exportHref = `/api/devices/export.xlsx${exportParams.size ? `?${exportParams}` : ""}`;

  return (
    <div className="flex flex-col">
      <PageHeader
        title="Devices"
        facts={[
          { label: "Known", value: devices.length, mono: true },
          { label: "Online", value: online, mono: true },
          { label: "Pending", value: devices.filter((d) => d.access === "pending").length, mono: true },
        ]}
        actions={
          <a
            href={exportHref}
            download
            className="inline-flex h-11 items-center gap-2 rounded-lg border border-line2 bg-card px-4 text-sm font-medium text-text hover:bg-card2"
          >
            <FileSpreadsheet className="size-4" aria-hidden />
            Download Excel
          </a>
        }
      />
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      {devicesRes.error && <Notice tone="error">{devicesRes.error}</Notice>}
      <section className="min-w-0 overflow-hidden rounded-[14px] border border-line bg-card shadow-[var(--shadow)]">
        <div className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-center">
          <label className="flex h-11 items-center gap-2 rounded-lg border border-line2 bg-card px-3 text-text2 lg:w-[260px]">
            <Search className="size-4 shrink-0" aria-hidden />
            <input
              type="search"
              aria-label="Search devices"
              placeholder="Name, IP or MAC"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full min-w-0 bg-transparent text-sm text-text outline-none placeholder:text-text2"
            />
          </label>
          <label className="lg:w-48">
            <span className="sr-only">Access</span>
            <select className={inputClass} value={access} onChange={(e) => setAccess(e.target.value as Access | "all")}>
              <option value="all">Any access</option>
              {(Object.keys(ACCESS_LABELS) as Access[]).filter((key) => key !== "guest").map((key) => (
                <option key={key} value={key}>
                  {ACCESS_LABELS[key]}
                </option>
              ))}
            </select>
          </label>
          <div className="-mx-1 flex gap-1 overflow-x-auto px-1 lg:ml-auto lg:flex-wrap lg:justify-end" role="group" aria-label="Filter by group">
            <Chip active={groupId === "all"} count={base.length} onClick={() => setGroupId("all")}>
              All
            </Chip>
            {attention.length > 0 && (
              <Chip active={groupId === "issues"} count={attention.length} onClick={() => setGroupId("issues")}>
                <span className={attention.some((d) => d.health === "critical") ? "text-bad" : "text-accent-text"}>Needs attention</span>
              </Chip>
            )}
            {chips.map(({ group, count }) => (
              <Chip key={group.id} active={groupId === group.id} count={count} onClick={() => setGroupId(group.id)}>
                {group.name}
              </Chip>
            ))}
          </div>
        </div>
        <DeviceTable devices={shown} groups={groups} loading={devicesRes.loading} onDelete={(d) => void remove(d)} />
      </section>
    </div>
  );
}
