"use client";

import { useRef, useState } from "react";

import { SelectField, Switch, TextField } from "@/components/kit/basics";
import { useDialogs } from "@/components/kit/dialogs";
import { Loaded } from "@/components/kit/states";
import { PartError, useFormPart } from "@/components/settings/form";
import { Block, Fold, FormBtn } from "@/components/settings/parts";
import { nextRun, REPEATS } from "@/components/settings/schedule";
import { api, errorText } from "@/lib/api";
import { hasDay, toggleDay } from "@/lib/days";
import { useCanEdit } from "@/lib/can-edit";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings-context";
import type { MaintenanceWindow } from "@/lib/types";
import { useFormat } from "@/lib/use-format";
import { useResource } from "@/lib/use-resource";

const DURATIONS = [5, 10, 15, 30, 45, 60, 90, 120];

/** A new window has a negative id until it is saved. */
const isNew = (w: MaintenanceWindow) => w.id < 0;

export function MaintenanceSection() {
  const t = useT();
  const { confirm, toast } = useDialogs();
  const res = useResource<MaintenanceWindow[]>("/maintenance-windows");
  const [drafts, setDrafts] = useState<Record<number, MaintenanceWindow>>({});
  const nextId = useRef(-1);

  const saved = res.data ?? [];
  const list = [...saved.map((w) => drafts[w.id] ?? w), ...Object.values(drafts).filter(isNew)];
  const dirty = list.filter((w) => isNew(w) || JSON.stringify(saved.find((o) => o.id === w.id)) !== JSON.stringify(w));
  const drop = (id: number) => setDrafts(({ [id]: _dropped, ...rest }) => rest);

  const error = useFormPart("maintenance", {
    changes: dirty.length,
    save: async () => {
      for (const w of dirty) {
        const { id, ...body } = w;
        await (isNew(w) ? api.post("/maintenance-windows", body) : api.patch(`/maintenance-windows/${id}`, body));
        await res.reload();
        drop(id);
      }
    },
    reset: () => setDrafts({}),
  });

  function add() {
    const id = nextId.current--;
    setDrafts({ ...drafts, [id]: { id, name: t("settings.window.new"), start_time: "03:00", duration_min: 15, days: 127, enabled: true, mute_alerts: true, pause_isolation: true } });
  }

  async function remove(w: MaintenanceWindow) {
    if (isNew(w)) return drop(w.id);
    if (!(await confirm({ title: t("settings.deleteTitle", { name: w.name }), text: t("settings.noUndo"), action: t("common.delete"), danger: true }))) return;
    try {
      await api.del(`/maintenance-windows/${w.id}`);
      await res.reload();
      drop(w.id);
      toast(t("settings.deleted", { name: w.name }));
    } catch (err) {
      toast(t("common.changeFailed", { reason: errorText(err, t) }));
    }
  }

  return (
    <Loaded data={res.data} error={res.error} onRetry={res.reload} rows={1}>
      {() => (
        <>
          {error && <div className="blk"><PartError id="maintenance" error={error} /></div>}
          <div>
            {list.map((w) => <WindowFold key={w.id} window={w} onChange={(next) => setDrafts({ ...drafts, [w.id]: next })} onDelete={() => void remove(w)} />)}
          </div>
          <Block>
            {list.length === 0 && <p>{t("settings.window.none")}</p>}
            <div className="acts2"><FormBtn onClick={add}>{t("settings.window.add")}</FormBtn><small>{t("settings.window.note")}</small></div>
          </Block>
        </>
      )}
    </Loaded>
  );
}

function WindowFold({ window: w, onChange, onDelete }: { window: MaintenanceWindow; onChange: (next: MaintenanceWindow) => void; onDelete: () => void }) {
  const t = useT();
  const format = useFormat();
  const canEdit = useCanEdit();
  const { settings } = useSettings();
  const preset = (REPEATS as readonly number[]).includes(w.days);
  const [custom, setCustom] = useState(!preset);
  const set = (change: Partial<MaintenanceWindow>) => onChange({ ...w, ...change });
  const run = w.enabled ? nextRun(w.days, w.start_time, settings.timezone) : null;
  const durations = DURATIONS.includes(w.duration_min) ? DURATIONS : [...DURATIONS, w.duration_min].sort((a, b) => a - b);

  return (
    <Fold
      title={w.name || t("settings.window.new")}
      sub={<><span className="num">{w.start_time}</span> · {t("settings.window.minutes", { n: w.duration_min })} · {format.daysMask(w.days).toLowerCase()}</>}
      tags={<span className="tg3" suppressHydrationWarning>{run ? t("settings.window.next", { when: format.when(run) }) : t("settings.window.off")}</span>}
      open={isNew(w)}
    >
      <div className="fgrid">
        <TextField label={t("settings.window.name")} value={w.name} maxLength={64} required onChange={(e) => set({ name: e.target.value })} />
        <TextField label={t("settings.window.start")} type="time" className="num" required value={w.start_time} onChange={(e) => e.target.value && set({ start_time: e.target.value })} />
        <SelectField label={t("settings.window.duration")} value={w.duration_min} onChange={(e) => set({ duration_min: Number(e.target.value) })}>
          {durations.map((n) => <option key={n} value={n}>{t("settings.window.minutes", { n })}</option>)}
        </SelectField>
        <SelectField label={t("settings.window.repeat")} value={custom ? "custom" : w.days} onChange={(e) => {
          setCustom(e.target.value === "custom");
          if (e.target.value !== "custom") set({ days: Number(e.target.value) });
        }}>
          {REPEATS.map((mask) => <option key={mask} value={mask}>{format.daysMask(mask)}</option>)}
          <option value="custom">{t("settings.window.custom")}</option>
        </SelectField>
      </div>
      {custom && (
        <div className="days" role="group" aria-label={t("settings.window.days")}>
          {/* At least one day stays on: the API refuses a window that never runs. */}
          {format.days("long").map((day, i) => (
            <button key={day} type="button" aria-label={day} aria-pressed={hasDay(w.days, i)} disabled={!canEdit} onClick={() => set({ days: toggleDay(w.days, i) || w.days })}>{format.days("narrow")[i]}</button>
          ))}
        </div>
      )}
      <Switch label={t("settings.window.enabled")} checked={w.enabled} onChange={(enabled) => set({ enabled })} />
      <Switch label={t("settings.window.mute")} checked={w.mute_alerts} onChange={(mute_alerts) => set({ mute_alerts })} />
      <Switch label={t("settings.window.pause")} hint={t("settings.window.pauseHint")} checked={w.pause_isolation} onChange={(pause_isolation) => set({ pause_isolation })} />
      <div className="acts2"><FormBtn tone="d" onClick={onDelete}>{t("settings.window.delete")}</FormBtn></div>
    </Fold>
  );
}
