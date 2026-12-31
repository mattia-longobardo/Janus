"use client";

import { useState } from "react";

import { useDialogs } from "@/components/kit/dialogs";
import { Note } from "@/components/kit/states";
import { api, errorText } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings-context";
import type { Group } from "@/lib/types";

interface CompactResult {
  moves: { device_id: string; name: string; from: string; to: string }[];
  unchanged: number;
  pinned: { name: string; ip: string }[];
}

/** Renumbers a group's devices from the start of its range: preview first, then apply on confirmation. */
export function useCloseGaps(): { run: (group: Pick<Group, "id">) => Promise<void>; busy: boolean } {
  const t = useT();
  const { confirm, toast } = useDialogs();
  const { settings } = useSettings();
  const [busy, setBusy] = useState(false);

  async function run(group: Pick<Group, "id">) {
    setBusy(true);
    try {
      const preview = await api.post<CompactResult>(`/groups/${group.id}/compact?dry_run=true`);
      if (!preview.moves.length) return toast(t("groups.gapsNone"));
      const ok = await confirm({
        title: t("groups.gaps"),
        action: t("groups.gapsApply"),
        text: (
          <>
            <p>{t("groups.gapsText", { n: preview.moves.length })}</p>
            <ul className="moves" tabIndex={0} aria-label={t("groups.gapsList")}>
              {preview.moves.map((m) => <li key={m.device_id}><span>{m.name}</span><span className="num">{m.from} → {m.to}</span></li>)}
              {preview.pinned.map((p) => <li key={p.ip}><span>{p.name}</span><span className="num">{p.ip}</span><span className="tg3">{t("groups.gapsFixed")}</span></li>)}
            </ul>
            <Note>{t(settings.sync_mode === "apply" ? "groups.gapsNote" : "groups.gapsDry")} {t("groups.gapsRenew")}</Note>
          </>
        ),
      });
      if (!ok) return;
      const done = await api.post<CompactResult>(`/groups/${group.id}/compact?dry_run=false`);
      toast(t("groups.gapsDone", { n: done.moves.length }));
    } catch (err) {
      toast(t("common.changeFailed", { reason: errorText(err, t) }));
    } finally {
      setBusy(false);
    }
  }
  return { run, busy };
}

export function useDeleteGroup(): (group: Pick<Group, "id" | "name">) => Promise<boolean> {
  const t = useT();
  const { confirm, toast } = useDialogs();
  return async (group) => {
    if (!(await confirm({ title: t("groups.confirmDelete", { name: group.name }), text: t("groups.confirmDeleteText"), action: t("common.delete"), danger: true }))) return false;
    try {
      await api.del(`/groups/${group.id}`);
      toast(t("groups.deleted", { name: group.name }));
      return true;
    } catch (err) {
      toast(t("common.changeFailed", { reason: errorText(err, t) }));
      return false;
    }
  };
}
