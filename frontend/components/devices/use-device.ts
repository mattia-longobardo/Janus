"use client";

import { useRouter } from "next/navigation";

import { useDialogs } from "@/components/kit/dialogs";
import { sortServices } from "@/components/devices/advice";
import { api, errorText } from "@/lib/api";
import { useDeviceActions } from "@/lib/device-actions";
import { useGroups } from "@/lib/devices";
import { useFeatures } from "@/lib/features";
import { useT } from "@/lib/i18n";
import { deviceLook, guestLook } from "@/lib/look";
import { useSettings } from "@/lib/settings-context";
import type { Device, Facts, FactValue, ServiceItem } from "@/lib/types";
import { useResource } from "@/lib/use-resource";

export type DeviceTab = "info" | "dns" | "events";

/** The device on screen with its group and look, and the commands of its header. */
export function useDevice(id: string) {
  const t = useT();
  const router = useRouter();
  const { features } = useFeatures();
  const res = useResource<Device>(`/devices/${id}`, { refreshMs: 15_000 });
  const { groups } = useGroups();
  const actions = useDeviceActions();
  const device = res.data;
  const missing = !device && res.error?.toLowerCase() === t("backend.device_not_found").toLowerCase();
  return {
    ...res, device, missing, groups, actions,
    group: groups.find((g) => g.id === device?.group_id),
    look: device && deviceLook(device, groups, guestLook(features)),
    remove: async () => { if (device && (await actions.remove([device]))) router.push("/devices"); },
  };
}
export type DeviceState = ReturnType<typeof useDevice>;

/** Saves some fields of a device; resolves to an error sentence, or null. */
export function useSaveDevice(device: Pick<Device, "id">) {
  const t = useT();
  const { toast } = useDialogs();
  return async (body: Partial<Pick<Device, "name" | "group_id" | "static_ip" | "access">>, done: string): Promise<string | null> => {
    try {
      await api.patch<Device>(`/devices/${device.id}`, body);
      toast(done);
      return null;
    } catch (err) {
      return errorText(err, t);
    }
  };
}

export async function nextFreeIp(groupId: number, deviceId: string): Promise<string | null> {
  return (await api.get<{ ip: string | null }>(`/groups/${groupId}/next-free-ip?device_id=${deviceId}`)).ip;
}

/** Open ports, with the two things to do about them: mute one, scan again. */
export function useSecurity(device: Pick<Device, "id" | "last_ip">) {
  const t = useT();
  const { toast } = useDialogs();
  const { scan_window } = useSettings().settings;
  const res = useResource<ServiceItem[]>(`/devices/${device.id}/services`, { refreshMs: 15_000 });
  const run = async (work: () => Promise<unknown>, done: string) => {
    try {
      await work();
      toast(done);
    } catch (err) {
      toast(t("common.changeFailed", { reason: errorText(err, t) }));
    }
  };
  return {
    ...res,
    services: sortServices(res.data ?? []),
    scanWindow: scan_window,
    canScan: Boolean(device.last_ip),
    scan: () => run(() => api.post(`/devices/${device.id}/scan`), t("devices.done.scan", scan_window)),
    mute: (s: ServiceItem) => run(
      () => api.patch(`/devices/${device.id}/services/${s.port}/${s.proto}`, { muted: !s.muted }),
      t(s.muted ? "devices.done.unmuted" : "devices.done.muted", { port: `${s.port}/${s.proto}` }),
    ),
  };
}
export type Security = ReturnType<typeof useSecurity>;

const FIELDS = ["vendor", "model", "hostname", "type", "os", "services", "ssdp_server"] as const;
export type IdentityFact = { field: (typeof FIELDS)[number]; fact: FactValue; source: string };

/** What the device says about itself, and who said it. */
export function useIdentity(device: Pick<Device, "id">): { facts: IdentityFact[]; loaded: boolean; error?: string } {
  const t = useT();
  const res = useResource<Facts>(`/devices/${device.id}/facts`, { refreshMs: 60_000 });
  const label = (field: string, source: string) => {
    if (source === "oui") return t("devices.source.oui");
    if (source === "dhcp") return t(field === "hostname" ? "devices.source.dhcp" : "devices.source.dhcpPrint");
    return { mdns: "mDNS", netbios: "NetBIOS", ssdp: "SSDP" }[source] ?? source;
  };
  const summary = res.data?.summary ?? {};
  return {
    facts: FIELDS.flatMap((field) => (summary[field] ? [{ field, fact: summary[field], source: label(field, summary[field].source) }] : [])),
    loaded: res.data !== undefined,
    error: res.error,
  };
}
