"use client";

import { useState } from "react";

import { useCloseGaps, useDeleteGroup } from "@/components/groups/close-gaps";
import { badRange, groupChanges, groupDraft, groupHasProblems, MAX_SCAN_HOURS, type GroupDraft } from "@/components/groups/draft";
import { EditorFrame } from "@/components/groups/editor-frame";
import { LookFields } from "@/components/groups/look";
import { RangeFields, RuleField } from "@/components/groups/rule-field";
import { HoursTag, useHoursText } from "@/components/hours";
import { HoursEditor } from "@/components/hours-editor";
import { Btn, SelectField, TextField } from "@/components/kit/basics";
import { useDialogs } from "@/components/kit/dialogs";
import { api, errorText } from "@/lib/api";
import { useCanEdit } from "@/lib/can-edit";
import { useFeatures } from "@/lib/features";
import { useT } from "@/lib/i18n";
import { lanOnlyAllowed } from "@/lib/provider-status";
import { isValid } from "@/lib/schedule";
import { useSettings } from "@/lib/settings-context";
import type { Access, Group } from "@/lib/types";

/** Desktop editor of a group, or of a new one. Only what was typed is kept over the saved group, so a refresh never wipes it. */
export function GroupEditor({ group, usage, onClose }: { group?: Group; usage: (start: string, end: string) => { used: number; total: number }; onClose: () => void }) {
  const t = useT();
  const { toast } = useDialogs();
  const { features } = useFeatures();
  const { settings } = useSettings();
  const [edits, setEdits] = useState<Partial<GroupDraft>>({});
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canEdit = useCanEdit();
  const gaps = useCloseGaps();
  const remove = useDeleteGroup();
  const hoursText = useHoursText();

  const draft = { ...groupDraft(group), ...edits };
  const set = (patch: Partial<GroupDraft>) => { setEdits({ ...edits, ...patch }); setError(null); };
  const changes = groupChanges(draft, group);
  const wrongRange = badRange(draft.range_start, draft.range_end);
  const rangeError = (tried || Boolean(draft.range_start && draft.range_end)) && wrongRange ? t("groups.badRange") : undefined;
  const span = wrongRange ? null : usage(draft.range_start.trim(), draft.range_end.trim());
  const dhcp = features?.providers?.dhcp;
  const lanOnly = lanOnlyAllowed(features);
  const count = group?.device_count ?? 0;

  async function save() {
    setTried(true);
    if (groupHasProblems(draft)) return setError(t(isValid(draft.access_hours) ? "groups.fix" : "hours.fix"));
    setBusy(true);
    try {
      if (group) await api.patch(`/groups/${group.id}`, changes);
      else await api.post("/groups", changes);
      toast(t(group ? "groups.saved" : "groups.created", { name: draft.name.trim() }));
      onClose();
    } catch (err) {
      setError(errorText(err, t));
    } finally {
      setBusy(false);
    }
  }

  return (
    <EditorFrame
      title={group ? t("groups.editNamed", { name: group.name }) : t("groups.new")}
      error={error} busy={busy} canSave={!group || Object.keys(changes).length > 0} onSave={() => void save()} onClose={onClose}
      foot={group && (
        <>
          <Btn kind="danger" write disabled={count > 0} aria-describedby={count ? "delete-why" : undefined} onClick={() => void remove(group).then((ok) => ok && onClose())}>{t("common.delete")}</Btn>
          {count > 0 && <small id="delete-why" className="why">{t("groups.moveFirst", { n: count })}</small>}
        </>
      )}
    >
      <div className="blk">
        <TextField label={t("groups.name")} value={draft.name} maxLength={64} required placeholder={t("groups.namePlaceholder")} onChange={(e) => set({ name: e.target.value })} aria-invalid={tried && !draft.name.trim() ? true : undefined} />
        <LookFields color={draft.color} icon={draft.icon} onColor={(color) => set({ color })} onIcon={(icon) => set({ icon })} />
      </div>
      <div className="blk">
        <RangeFields start={draft.range_start} end={draft.range_end} onStart={(range_start) => set({ range_start })} onEnd={(range_end) => set({ range_end })} endError={rangeError} placeholder={settings.network.gateway.replace(/\d+$/, "10")} />
        <div className="acts2">
          <small>{span && t("groups.rangeSize", { n: span.total, free: span.total - span.used })}</small>
          <span className="sp" />
          {group && <button type="button" className="xb" disabled={!canEdit || gaps.busy || count === 0} onClick={() => void gaps.run(group)}>{t("groups.gapsMore")}</button>}
        </div>
      </div>
      <div className="blk">
        <SelectField
          label={t("groups.startingAccess")} value={draft.default_access} onChange={(e) => set({ default_access: e.target.value as Access })}
          hint={<>{t("groups.startingAccessHint")}{!lanOnly && dhcp && ` ${t("groups.noLanOnly", { provider: dhcp.label })}`}</>}
        >
          <option value="authorized">{t("common.access.authorized")}</option>
          {(lanOnly || group?.default_access === "lan_only") && <option value="lan_only">{t("common.access.lan_only")}</option>}
        </SelectField>
      </div>
      <div className="blk">
        <div className="acts2"><h3>{t("hours.title")}</h3><span className="sp" /><HoursTag hours={group?.hours} of="group" /></div>
        {group?.hours && group.hours.state !== "unsupported" && <p suppressHydrationWarning>{hoursText(group.hours)}</p>}
        <HoursEditor of="groups" value={draft.access_hours} saved={group?.access_hours} color={draft.color} onChange={(access_hours) => set({ access_hours })} />
      </div>
      <div className="blk">
        <RuleField label={t("groups.offlineRule")} rule={draft.offline} onChange={(offline) => set({ offline })} />
        <RuleField label={t("groups.scanRule")} rule={draft.scan} max={MAX_SCAN_HOURS} onChange={(scan) => set({ scan })} hint={t("groups.scanWindow", settings.scan_window)} />
      </div>
    </EditorFrame>
  );
}
