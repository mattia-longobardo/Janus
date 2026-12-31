"use client";

import { useEffect, useRef, useState } from "react";

import { useDialogs } from "@/components/kit/dialogs";
import { api, errorText } from "@/lib/api";
import { enforcementText } from "@/lib/device-actions";
import { useGroups } from "@/lib/devices";
import { useFeatures } from "@/lib/features";
import { newGuestExpiry } from "@/lib/guests";
import { useT } from "@/lib/i18n";
import { lanOnlyAllowed } from "@/lib/provider-status";
import type { Access, Approval, Device, ExpiryInput, Guest } from "@/lib/types";

export type Choice = Extract<Access, "authorized" | "lan_only" | "guest">;
export type ApprovalProblem = { field: "name" | "group" | "ip" | "form"; text: string };

/** The state of one approval: name, group, access and address, or a guest with its expiry. The two layouts only draw it. */
export function useApproval(device: Device, onDone?: () => void) {
  const t = useT();
  const { toast } = useDialogs();
  const { groups } = useGroups();
  const { features } = useFeatures();
  const [name, setName] = useState(device.dhcp_hostname ?? device.name);
  const [groupId, setGroupId] = useState<number | null>(null);
  const [ip, setIp] = useState("");
  const [picked, setAccess] = useState<Choice | null>(null);
  const [expiry, setExpiry] = useState<ExpiryInput>({});
  const [problem, setProblem] = useState<ApprovalProblem | null>(null);
  const [busy, setBusy] = useState(false);

  const guestsOn = Boolean(features?.guests?.enabled) && device.access === "pending";
  const choices: Choice[] = ["authorized", ...(lanOnlyAllowed(features) ? ["lan_only" as const] : []), ...(guestsOn ? ["guest" as const] : [])];
  const group = groups.find((g) => g.id === groupId);
  // Until one is picked the access follows the group.
  const fallback: Choice = group?.default_access === "lan_only" && choices.includes("lan_only") ? "lan_only" : "authorized";
  const access = picked && choices.includes(picked) ? picked : fallback;

  const wanted = useRef<number | null>(null);
  async function firstFree(id: number | null = groupId) {
    if (id === null) return;
    wanted.current = id;
    try {
      const result = await api.get<{ ip: string | null }>(`/groups/${id}/next-free-ip?device_id=${device.id}`);
      if (wanted.current !== id) return; // another group was chosen meanwhile
      setIp(result.ip ?? "");
      setProblem(result.ip ? null : { field: "ip", text: t("pending.noFreeIp") });
    } catch (err) {
      if (wanted.current === id) setProblem({ field: "ip", text: errorText(err, t) });
    }
  }
  useEffect(() => {
    if (groupId === null) return;
    setProblem(null);
    void firstFree(groupId);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new group asks for an address
  }, [groupId]);

  async function approve(): Promise<boolean> {
    if (!name.trim()) return setProblem({ field: "name", text: t("pending.needName") }), false;
    if (access !== "guest" && groupId === null) return setProblem({ field: "group", text: t("pending.needGroup") }), false;
    setBusy(true);
    setProblem(null);
    try {
      if (access === "guest") {
        await api.post<Guest>(`/devices/${device.id}/guest`, { name: name.trim(), ...newGuestExpiry(expiry) });
        toast(t("pending.guestDone", { name: name.trim() }));
      } else {
        const body = { name: name.trim(), group_id: groupId, access, ...(ip.trim() && { static_ip: ip.trim() }) };
        const { enforcement } = await api.post<Approval>(`/devices/${device.id}/approve`, body);
        toast([t("devices.done.approved", { name: name.trim() }), enforcementText(enforcement, t)].filter(Boolean).join(" "));
      }
      onDone?.();
      return true;
    } catch (err) {
      setProblem({ field: "form", text: errorText(err, t) });
      return false;
    } finally {
      setBusy(false);
    }
  }

  return {
    name, setName, groups, group, groupId, setGroupId, ip, setIp, firstFree, access, choices, setExpiry, problem, busy, approve,
    // A guest starts from the default expiry: one chosen before another access must not be sent later.
    setAccess: (value: Choice) => { setExpiry({}); setAccess(value); },
  };
}
