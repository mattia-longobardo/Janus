"use client";

import { useCallback, useMemo } from "react";

import { useDialogs } from "@/components/kit/dialogs";
import { api, errorText } from "@/lib/api";
import { translateBackend } from "@/lib/backend-text";
import { useT, type T } from "@/lib/i18n";
import type { Access, Approval, Device, Group } from "@/lib/types";

type Target = Pick<Device, "id" | "name">;

/** What the DHCP provider did with an approval or a block, in one sentence ("" when it was applied). */
export function enforcementText(enforcement: string, t: T): string {
  if (enforcement === "dry-run") return t("devices.enforce.dry");
  if (enforcement === "no provider") return t("devices.enforce.none");
  if (enforcement.startsWith("failed: ")) return t("devices.enforce.failed", { reason: translateBackend(enforcement.slice(8), t) });
  return "";
}

export interface DeviceActions {
  /** All of these ask first when needed, report the result in a toast and resolve to true when something changed. */
  block: (devices: readonly Target[]) => Promise<boolean>;
  unblock: (device: Target & Pick<Device, "group_id">) => Promise<boolean>;
  move: (devices: readonly Target[], group: Pick<Group, "id" | "name">) => Promise<boolean>;
  remove: (devices: readonly Target[]) => Promise<boolean>;
  approve: (device: Target, body: { name: string; group_id: number; access?: Access; static_ip?: string }) => Promise<boolean>;
}

/** The changes to devices every page shares. The API has no bulk call: each device is one request, and a partial result names who failed. */
export function useDeviceActions(): DeviceActions {
  const t = useT();
  const { confirm, toast } = useDialogs();

  const each = useCallback(
    async <R,>(devices: readonly Target[], call: (device: Target) => Promise<R>, done: (results: R[]) => string): Promise<boolean> => {
      const results: R[] = [];
      const failed: { name: string; reason: string }[] = [];
      for (const device of devices) {
        try {
          results.push(await call(device));
        } catch (err) {
          failed.push({ name: device.name, reason: errorText(err, t) });
        }
      }
      if (!failed.length) toast(done(results));
      else if (devices.length === 1) toast(t("common.changeFailed", { reason: failed[0].reason }));
      else toast(t("common.partial", { ok: results.length, n: devices.length, names: failed.map((f) => `${f.name} (${f.reason})`).join(", ") }));
      return results.length > 0;
    },
    [t, toast],
  );

  return useMemo<DeviceActions>(() => {
    const one = (devices: readonly Target[]) => devices[0]?.name ?? "";
    const withNote = (text: string, results: Approval[]) => {
      const note = results.map((r) => enforcementText(r.enforcement, t)).find(Boolean);
      return note ? `${text} ${note}` : text;
    };
    return {
      block: async (devices) => {
        const n = devices.length;
        const title = n === 1 ? t("devices.confirm.block", { name: one(devices) }) : t("devices.confirm.blockMany", { n });
        if (!(await confirm({ title, text: t("devices.confirm.blockText"), action: t("common.block"), danger: true }))) return false;
        return each(devices, (d) => api.post<Approval>(`/devices/${d.id}/block`), (r) => withNote(n === 1 ? t("devices.done.blocked", { name: one(devices) }) : t("devices.done.blockedMany", { n }), r));
      },
      // Back to the starting access of its group: Janus does not keep what it was before the block.
      unblock: (device) => each([device], async (d) => {
        const group = (await api.get<Group[]>("/groups")).find((g) => g.id === device.group_id);
        return api.patch<Device>(`/devices/${d.id}`, { access: group?.default_access ?? "authorized" });
      }, () => t("devices.done.unblocked", { name: device.name })),
      // Every group has its own range: a move also takes the first free address there.
      move: (devices, group) => each(devices, async (d) => {
        const { ip } = await api.get<{ ip: string | null }>(`/groups/${group.id}/next-free-ip?device_id=${d.id}`);
        if (!ip) throw new Error(t("devices.noFreeIp", { group: group.name }));
        return api.patch<Device>(`/devices/${d.id}`, { group_id: group.id, static_ip: ip });
      }, () =>
        devices.length === 1 ? t("devices.done.moved", { name: one(devices), group: group.name }) : t("devices.done.movedMany", { n: devices.length, group: group.name })),
      remove: async (devices) => {
        const n = devices.length;
        const title = n === 1 ? t("devices.confirm.delete", { name: one(devices) }) : t("devices.confirm.deleteMany", { n });
        if (!(await confirm({ title, text: t("devices.confirm.deleteText"), action: t("common.delete"), danger: true }))) return false;
        return each(devices, (d) => api.del(`/devices/${d.id}`), () => (n === 1 ? t("devices.done.deleted", { name: one(devices) }) : t("devices.done.deletedMany", { n })));
      },
      approve: (device, body) => each([device], (d) => api.post<Approval>(`/devices/${d.id}/approve`, body), (r) => withNote(t("devices.done.approved", { name: body.name }), r)),
    };
  }, [confirm, each, t]);
}
