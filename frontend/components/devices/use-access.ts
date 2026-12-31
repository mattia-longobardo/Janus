"use client";

import { useRef, useState } from "react";

import { nextFreeIp, useSaveDevice } from "@/components/devices/use-device";
import { errorText } from "@/lib/api";
import { useDeviceActions } from "@/lib/device-actions";
import { useFeatures } from "@/lib/features";
import { useT } from "@/lib/i18n";
import { lanOnlyAllowed } from "@/lib/provider-status";
import type { Access, Device, Group } from "@/lib/types";

type Draft = { group_id: number | null; access: Access; static_ip: string };

/** Accesses an approved device can have. LAN only stays in the list while the device has it, even when the provider lost it. */
export function useAccessChoices(device: Pick<Device, "access">): Access[] {
  const { features } = useFeatures();
  return ["authorized", ...(lanOnlyAllowed(features) || device.access === "lan_only" ? ["lan_only" as const] : []), "blocked"];
}

/** Group, access and reserved IP, edited together: a new group brings the first free address of its range. */
export function useAccessForm(device: Device) {
  const t = useT();
  const save = useSaveDevice(device);
  const { block } = useDeviceActions();
  // Only what the user changed, so a refresh of the device still shows in the other fields.
  const [draft, setDraft] = useState<Partial<Draft>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const wanted = useRef<number | null>(null);
  const saved: Draft = { group_id: device.group_id, access: device.access, static_ip: device.static_ip ?? "" };
  const value: Draft = { ...saved, ...draft };
  const dirty = value.group_id !== saved.group_id || value.access !== saved.access || value.static_ip.trim() !== saved.static_ip;
  const change = (part: Partial<Draft>) => { setError(null); setDraft((now) => ({ ...now, ...part })); };

  async function firstFree(groupId = value.group_id) {
    if (groupId === null) return;
    wanted.current = groupId;
    try {
      const ip = await nextFreeIp(groupId, device.id);
      if (wanted.current !== groupId) return; // another group was chosen meanwhile
      if (ip) change({ static_ip: ip });
      else setError(t("pending.noFreeIp"));
    } catch (err) {
      setError(errorText(err, t));
    }
  }
  function setGroup(id: number) {
    wanted.current = null;
    if (id === device.group_id) return change({ group_id: id, static_ip: saved.static_ip });
    change({ group_id: id, static_ip: "" });
    void firstFree(id);
  }
  async function submit() {
    setBusy(true);
    const ip = value.static_ip.trim();
    const body = {
      ...(value.group_id !== saved.group_id && { group_id: value.group_id }),
      ...(ip !== saved.static_ip && { static_ip: ip || null }),
      ...(value.access !== saved.access && value.access !== "blocked" && { access: value.access }),
    };
    const failed = Object.keys(body).length ? await save(body, t("devices.done.saved", { name: device.name })) : null;
    if (failed) setError(failed);
    else if (value.access !== "blocked" || saved.access === "blocked" || (await block([device]))) setDraft({});
    else setDraft({ access: "blocked" });
    setBusy(false);
  }
  return { value, dirty, error, busy, change, setGroup, firstFree, submit, reset: () => { setDraft({}); setError(null); } };
}

/** Phone: one change at a time, saved at once. */
export function useAccessRows(device: Device) {
  const t = useT();
  const save = useSaveDevice(device);
  const { move, block } = useDeviceActions();
  const done = t("devices.done.saved", { name: device.name });
  return {
    setGroup: (group: Group) => move([device], group),
    setAccess: async (access: Access): Promise<string | null> => (access === "blocked" ? (await block([device]), null) : save({ access }, done)),
    setIp: (ip: string | null) => save({ static_ip: ip }, done),
    reserveFirst: async (): Promise<string | null> => {
      try {
        const ip = device.group_id === null ? null : await nextFreeIp(device.group_id, device.id);
        return ip ? save({ static_ip: ip }, done) : t("pending.noFreeIp");
      } catch (err) {
        return errorText(err, t);
      }
    },
  };
}
