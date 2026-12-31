"use client";

import { useEffect, useMemo, useState } from "react";

import { useDialogs } from "@/components/kit/dialogs";
import { api, ApiError, errorText } from "@/lib/api";
import { useFeatures } from "@/lib/features";
import { ipSortKey } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { hasCapability } from "@/lib/provider-status";
import { useSettings } from "@/lib/settings-context";
import type { Device, EventItem } from "@/lib/types";
import { useResource } from "@/lib/use-resource";

const GUEST_HOURS = 24;

export type Uplink = { name: string; signal: number | null };
type UnifiClient = { mac: string; uplink: string | null; signal: number | null };

/** The pending queue, oldest first, and where each device is connected (only UniFi knows). */
export function usePending() {
  const res = useResource<Device[]>("/devices?access=pending", { refreshMs: 15_000 });
  const { features } = useFeatures();
  const unifi = features?.providers?.dhcp?.kind === "unifi" && hasCapability(features, "dhcp", "client_inventory");
  const clients = useResource<UnifiClient[]>(unifi && res.data?.length ? "/providers/unifi/clients" : null).data;
  const devices = useMemo(() => [...(res.data ?? [])].sort((a, b) => (a.first_seen ?? "").localeCompare(b.first_seen ?? "") || a.name.localeCompare(b.name, undefined, { numeric: true })), [res.data]);
  const uplink = (device: Device): Uplink | null => {
    const client = clients?.find((c) => c.mac.toLowerCase() === device.mac?.toLowerCase());
    return client?.uplink ? { name: client.uplink, signal: client.signal } : null;
  };
  return { ...res, devices, uplink };
}

export function useDeviceEvents(device: Pick<Device, "mac"> | undefined, limit: number) {
  return useResource<EventItem[]>(device?.mac ? `/events?mac=${encodeURIComponent(device.mac)}&limit=${limit}` : null, { refreshMs: 60_000 });
}

/** Whether the DHCP provider keeps unknown devices in a quarantine range, and whether this one is in it. */
export function useQuarantine() {
  const { settings: { network } } = useSettings();
  const active = hasCapability(useFeatures().features, "dhcp", "quarantine");
  const inside = (ip: string | null) =>
    active && ip !== null && ipSortKey(ip) >= ipSortKey(network.quarantine_start) && ipSortKey(ip) <= ipSortKey(network.quarantine_end);
  return { active, inside };
}

/** Admits every pending device as a guest for a day: one request each, and a partial result names who failed. */
export function useAllGuests() {
  const t = useT();
  const { confirm, toast } = useDialogs();
  const enabled = Boolean(useFeatures().features?.guests?.enabled);
  const [busy, setBusy] = useState(false);
  async function run(devices: readonly Device[]) {
    const n = devices.length;
    if (!(await confirm({ title: t("pending.allGuestsConfirm", { n }), text: t("pending.allGuestsText"), action: t("common.approve") }))) return;
    setBusy(true);
    const failed: string[] = [];
    for (const d of devices) {
      try {
        await api.post(`/devices/${d.id}/guest`, { name: d.dhcp_hostname ?? d.name, expires_in_hours: GUEST_HOURS });
      } catch (err) {
        failed.push(`${d.name} (${errorText(err, t)})`);
      }
    }
    setBusy(false);
    toast(failed.length ? t("common.partial", { ok: n - failed.length, n, names: failed.join(", ") }) : t("pending.allGuestsDone", { n }));
  }
  return { enabled, busy, run };
}

type Diff = { to_add: string[]; to_remove: string[]; failed: string[] };

/** Pushes the reservations to the DHCP provider now; in dry-run it only says what the provider would get. */
export function useSyncNow() {
  const t = useT();
  const { toast } = useDialogs();
  const { settings, reload } = useSettings();
  const { features } = useFeatures();
  const [busy, setBusy] = useState(false);
  const dry = settings.sync_mode !== "apply";
  const provider = features?.providers?.dhcp?.label ?? "DHCP";
  async function run() {
    setBusy(true);
    try {
      const diff = dry ? await api.get<Diff>("/sync/plan") : await api.post<Diff>("/sync/apply");
      const values = { provider, add: diff.to_add.length, remove: diff.to_remove.length, failed: diff.failed.length };
      toast(t(dry ? "pending.syncPlan" : diff.failed.length ? "pending.syncRefused" : "pending.syncDone", values));
    } catch (err) {
      // 409: the mode went back to dry-run meanwhile.
      if (err instanceof ApiError && err.status === 409) void reload();
      toast(errorText(err, t));
    } finally {
      setBusy(false);
    }
  }
  return { available: hasCapability(features, "dhcp", "reservations"), dry, busy, run };
}

/** The id after # in the address: other pages link to one request with it. */
export function useHashId(): string | null {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    const read = () => setId(window.location.hash.slice(1) || null);
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  return id;
}
