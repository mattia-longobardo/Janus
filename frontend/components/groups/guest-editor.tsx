"use client";

import { useState } from "react";

import { guestChanges, guestDraft, guestsHaveProblems, MAX_GUEST_HOURS, type GuestDraft } from "@/components/groups/draft";
import { EditorFrame } from "@/components/groups/editor-frame";
import { LookFields } from "@/components/groups/look";
import { RangeFields, RuleField } from "@/components/groups/rule-field";
import type { GuestsData } from "@/components/groups/use-groups-page";
import { useSaveGuests, type GuestSaveError } from "@/components/groups/use-save";
import { HoursTag, useHoursText } from "@/components/hours";
import { HoursEditor } from "@/components/hours-editor";
import { LinkBtn, TextField } from "@/components/kit/basics";
import { useDialogs } from "@/components/kit/dialogs";
import { ErrorState, Skeleton } from "@/components/kit/states";
import { useT } from "@/lib/i18n";
import { isValid } from "@/lib/schedule";
import { useSettings } from "@/lib/settings-context";

/** Desktop editor of the guests: like a group, but their pool lives in the network settings. */
export function GuestEditor({ data, usage, onClose }: { data: GuestsData; usage: { used: number; total: number } | null; onClose: () => void }) {
  const t = useT();
  const { toast } = useDialogs();
  const { settings } = useSettings();
  const save = useSaveGuests();
  const hoursText = useHoursText();
  const [edits, setEdits] = useState<Partial<GuestDraft>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Partial<GuestSaveError> | null>(null);

  const saved = data.settings;
  if (!saved) {
    return <aside className="side"><div className="card">{data.error ? <ErrorState title={t("groups.guestsError")} text={data.error} onRetry={data.reload} /> : <Skeleton rows={5} />}</div></aside>;
  }
  const draft = { ...guestDraft(saved, settings.network), ...edits };
  const set = (patch: Partial<GuestDraft>) => { setEdits({ ...edits, ...patch }); setError(null); };
  const changes = guestChanges(draft, saved, settings.network);

  async function submit() {
    if (!saved) return;
    if (guestsHaveProblems(draft)) return setError({ text: t(isValid(draft.access_hours) ? "groups.fix" : "hours.fix") });
    setBusy(true);
    const failed = await save(draft, saved);
    setBusy(false);
    if (failed) {
      setError(failed);
      // The pool is saved: only the refused edits stay in the form.
      if (failed.poolSaved) setEdits((e) => { const { start: _s, end: _e, ...rest } = e; return rest; });
      return;
    }
    toast(t("groups.saved", { name: t("common.guests") }));
    onClose();
  }

  return (
    <EditorFrame
      title={t("groups.editNamed", { name: t("common.guests") })}
      error={error && (error.field ? t("groups.fix") : error.text)} busy={busy}
      canSave={Object.keys(changes.network).length + Object.keys(changes.settings).length > 0} onSave={() => void submit()} onClose={onClose}
      foot={<LinkBtn kind="ghost" href="/guests">{t("groups.guestList")}</LinkBtn>}
    >
      <div className="blk">
        <TextField label={t("groups.name")} value={t("common.guests")} readOnly />
        <LookFields color={draft.color} icon={draft.icon} onColor={(color) => set({ color })} onIcon={(icon) => set({ icon })} />
      </div>
      <div className="blk">
        <h3>{t("groups.pool")}</h3>
        <RangeFields
          required={false} start={draft.start} end={draft.end} onStart={(start) => set({ start })} onEnd={(end) => set({ end })}
          startError={error?.field === "guest_start" ? error.text : undefined} endError={error?.field === "guest_end" ? error.text : undefined}
        />
        <p>{t("groups.poolText")}{usage && ` ${t("groups.poolUsage", { used: usage.used, size: usage.total })}`}</p>
      </div>
      <div className="blk">
        <h3>{t("groups.removal")}</h3>
        <RuleField label={t("groups.autoRule")} rule={draft.auto} max={MAX_GUEST_HOURS} onChange={(auto) => set({ auto })} />
        <RuleField label={t("groups.idleRule")} rule={draft.idle} max={MAX_GUEST_HOURS} onChange={(idle) => set({ idle })} />
        <p>{t("groups.ownExpiry")}</p>
      </div>
      <div className="blk">
        <div className="acts2"><h3>{t("hours.title")}</h3><span className="sp" /><HoursTag hours={saved.hours} of="group" /></div>
        {saved.hours && saved.hours.state !== "unsupported" && <p suppressHydrationWarning>{hoursText(saved.hours)}</p>}
        <HoursEditor of="guests" value={draft.access_hours} saved={saved.access_hours} color={draft.color} onChange={(access_hours) => set({ access_hours })} />
      </div>
    </EditorFrame>
  );
}
