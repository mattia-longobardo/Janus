"use client";

import clsx from "clsx";
import { Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

import { deleteDevice } from "@/lib/delete-device";
import { DeviceTable } from "@/components/device-table";
import { GateScene } from "@/components/gate-scene";
import { QuickApproveCard } from "@/components/overview-quick-approve";
import { Button, Chip, EmptyState, Facts, Led, Notice, SkeletonRows } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { useFeatures } from "@/lib/features";
import { filterDevices } from "@/lib/filter";
import { relativeTime } from "@/lib/format";
import { hasCapability, providerSummary } from "@/lib/provider-status";
import { useSettings } from "@/lib/settings-context";
import type { Approval, Device, Group } from "@/lib/types";
import { useResource } from "@/lib/use-resource";

export default function OverviewPage() {
  const { settings } = useSettings();
  const { features } = useFeatures();
  const devicesRes = useResource<Device[]>("/devices", { refreshMs: 15_000 });
  const groupsRes = useResource<Group[]>("/groups");
  const [query, setQuery] = useState("");
  const [groupId, setGroupId] = useState<number | "all" | "issues">("all");
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string }>();
  const search = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      if (target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      event.preventDefault();
      search.current?.focus();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const devices = useMemo(() => devicesRes.data ?? [], [devicesRes.data]);
  const groups = useMemo(() => groupsRes.data ?? [], [groupsRes.data]);
  const approved = useMemo(() => devices.filter((d) => d.access === "authorized" || d.access === "lan_only"), [devices]);
  const pending = devices.filter((d) => d.access === "pending");
  const blocked = devices.filter((d) => d.access === "blocked");
  const online = approved.filter((d) => d.online).length;
  const searched = useMemo(() => filterDevices(approved, { query, groupId: "all", access: "all" }), [approved, query]);
  const attention = searched.filter((d) => d.health !== "ok");
  const shown = groupId === "all" ? searched : groupId === "issues" ? attention : searched.filter((d) => d.group_id === groupId);
  const groupChips = groups
    .map((g) => ({ group: g, count: searched.filter((d) => d.group_id === g.id).length }))
    .filter((chip) => chip.count > 0);
  // Quarantine wording only makes sense when the DHCP provider can park unknown devices in a pool.
  const canQuarantine = hasCapability(features, "dhcp", "quarantine");
  const quarantine = canQuarantine && settings.sync_mode === "apply";
  const summary = providerSummary(features);

  async function block(device: Device) {
    if (!window.confirm(`Block ${device.name}? It will get no network.`)) return;
    try {
      const result = await api.post<Approval>(`/devices/${device.id}/block`);
      setNotice({ tone: "success", text: `${result.device.name} blocked — ${result.enforcement}` });
      await devicesRes.reload();
    } catch (err) {
      setNotice({ tone: "error", text: errorText(err) });
    }
  }

  async function remove(device: Device) {
    try {
      if (!(await deleteDevice(device))) return;
      setNotice({ tone: "success", text: `${device.name} deleted.` });
      await devicesRes.reload();
    } catch (err) {
      setNotice({ tone: "error", text: errorText(err) });
    }
  }

  async function quickDone(text: string) {
    setNotice({ tone: "success", text });
    await devicesRes.reload();
  }

  const legend = [
    { state: "on" as const, value: online, label: "Online" },
    { state: "off" as const, value: approved.length - online, label: "Offline" },
    { state: "wait" as const, value: pending.length, label: "Pending" },
    { state: "bad" as const, value: blocked.length, label: "Blocked" },
  ];

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex min-w-0 flex-col gap-2">
          <h1 className="font-display text-[28px] font-medium leading-tight tracking-[-0.01em] lg:text-[32px]">Home network</h1>
          <Facts
            facts={[
              { label: "Subnet", value: settings.network.subnet, mono: true },
              { label: "Gateway", value: settings.network.gateway, mono: true },
              { label: "Sync", value: `${settings.sync_mode}${summary ? `, ${summary}` : ""}` },
            ]}
          />
        </div>
        <label className="flex h-11 w-full items-center gap-2 rounded-lg border border-line2 bg-card px-3 text-text2 lg:w-[280px]">
          <Search className="size-4 shrink-0" aria-hidden />
          <input
            ref={search}
            type="search"
            aria-label="Search devices"
            placeholder="Name, IP or MAC"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-full w-full min-w-0 bg-transparent text-sm text-text outline-none placeholder:text-text2"
          />
          <kbd aria-hidden className="hidden rounded border border-line2 px-1.5 font-mono text-xs text-text2 lg:inline">
            /
          </kbd>
        </label>
      </header>

      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      {devicesRes.error && <Notice tone="error">{devicesRes.error}</Notice>}

      {/* On wide screens the queue is as tall as the scene card (legend + 380 px scene) and scrolls inside: the row
          height never depends on how many devices wait, so nothing below shifts when they load. */}
      <div className="grid gap-5 [--gate-card-h:434px] xl:grid-cols-[minmax(0,2fr)_minmax(320px,1fr)]">
        <section aria-labelledby="scene-h" className="min-w-0 overflow-hidden rounded-[14px] border border-line bg-card shadow-[var(--shadow)]">
          <h2 id="scene-h" className="sr-only">
            Network at a glance
          </h2>
          <dl className="grid grid-cols-4 gap-3 border-b border-line px-4 py-3 sm:flex sm:flex-wrap sm:gap-x-8 sm:px-5">
            {legend.map((item) => (
              <div key={item.label} className="flex flex-col gap-0.5 sm:flex-row-reverse sm:items-center sm:gap-2.5">
                <dt className="flex items-center gap-1.5 text-xs text-text2 sm:text-[13px]">
                  <Led state={item.state} />
                  {item.label}
                </dt>
                <dd className="m-0 font-mono text-lg font-medium leading-6 sm:text-xl">{devicesRes.loading ? "–" : item.value}</dd>
              </div>
            ))}
          </dl>
          {devicesRes.loading || groupsRes.loading ? (
            <div className="gate-scene" aria-hidden />
          ) : (
            <GateScene groups={groups} approved={approved} pending={pending} gatewayIp={settings.network.gateway} />
          )}
        </section>

        <section aria-labelledby="gate-h" className="flex min-w-0 flex-col overflow-hidden rounded-[14px] border border-line bg-card shadow-[var(--shadow)] xl:h-[var(--gate-card-h)]">
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
            <h2 id="gate-h" className="text-base font-medium">
              At the gate
            </h2>
            <span className="text-[13px] text-text2">{pending.length === 0 ? "nobody waiting" : `${pending.length} waiting`}</span>
          </div>
          {canQuarantine && pending.length > 0 && (
            <p className="border-b border-line px-5 py-2.5 text-[13px] text-text2">
              {quarantine ? "No internet access until you approve them." : "Detected; quarantine starts at the DHCP cutover."}
            </p>
          )}
          {devicesRes.loading ? (
            <SkeletonRows rows={3} height={72} label="Loading pending devices" />
          ) : pending.length === 0 ? (
            <EmptyState title="Nothing is waiting">New devices show up here as soon as they connect.</EmptyState>
          ) : (
            <>
              <div className="p-4 lg:hidden">
                <QuickApproveCard key={pending[0].id} device={pending[0]} groups={groups} onDone={(text) => void quickDone(text)} />
              </div>
              <ul aria-label="Waiting devices" className="max-h-[420px] min-h-0 flex-1 overflow-y-auto xl:max-h-none">
                {pending.map((d, i) => (
                  <li key={d.id} className={clsx("flex flex-col gap-3 border-b border-line px-5 py-4 last:border-0", i === 0 && "max-lg:hidden")}>
                    <div className="flex items-start justify-between gap-3">
                      <Link href={`/devices/${d.id}`} className="block min-w-0 truncate py-0.5 font-medium text-text hover:underline">
                        {d.name}
                      </Link>
                      <span className="flex shrink-0 items-center gap-2 text-[13px] text-text2">
                        <Led state="wait" />
                        {relativeTime(d.first_seen)}
                      </span>
                    </div>
                    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-[13px]">
                      <dt className="text-text2">IP now</dt>
                      <dd className="m-0 whitespace-nowrap font-mono">{d.last_ip ?? "none"}</dd>
                      <dt className="text-text2">MAC</dt>
                      <dd className="m-0 whitespace-nowrap font-mono">{d.mac ?? "unknown"}</dd>
                      <dt className="text-text2">Vendor</dt>
                      <dd className="m-0 truncate">
                        {d.vendor ?? (d.private_mac ? "Hidden, private MAC" : "Unknown")}
                      </dd>
                    </dl>
                    <div className="flex gap-2">
                      <Link
                        href={`/pending#${d.id}`}
                        className="inline-flex h-10 flex-1 items-center justify-center rounded-lg bg-accent px-4 text-sm font-medium text-accent-ink"
                      >
                        Approve…
                      </Link>
                      <Button variant="danger" className="h-10" onClick={() => void block(d)}>
                        Block
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>

      <section className="min-w-0 overflow-hidden rounded-[14px] border border-line bg-card shadow-[var(--shadow)]">
        <div className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-center lg:gap-6">
          <h2 className="shrink-0 whitespace-nowrap text-base font-medium">Approved devices</h2>
          <div className="-mx-1 flex gap-1 overflow-x-auto px-1 lg:flex-wrap lg:justify-end" role="group" aria-label="Filter by group">
            <Chip active={groupId === "all"} count={searched.length} onClick={() => setGroupId("all")}>
              All
            </Chip>
            {attention.length > 0 && (
              <Chip active={groupId === "issues"} count={attention.length} onClick={() => setGroupId("issues")}>
                <span className={attention.some((d) => d.health === "critical") ? "text-bad" : "text-accent-text"}>Needs attention</span>
              </Chip>
            )}
            {groupChips.map(({ group, count }) => (
              <Chip key={group.id} active={groupId === group.id} count={count} onClick={() => setGroupId(group.id)}>
                {group.name}
              </Chip>
            ))}
          </div>
        </div>
        <DeviceTable devices={shown} groups={groups} loading={devicesRes.loading || groupsRes.loading} onDelete={(d) => void remove(d)} />
      </section>
    </div>
  );
}
