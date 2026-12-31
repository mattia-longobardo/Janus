"use client";

import Link from "next/link";
import { useRef, type ReactNode } from "react";

import { Icon } from "@/components/icons";
import { RadioGroup } from "@/components/kit/basics";
import { Note } from "@/components/kit/states";
import { useCanEdit } from "@/lib/can-edit";
import { colorProps } from "@/lib/colors";
import { useFeatures } from "@/lib/features";
import { useI18n, type T } from "@/lib/i18n";
import { isOvernight, isWholeDay, MAX_SLOTS, nowIn, perDay, slotProblem, toggleDay } from "@/lib/schedule";
import { useSettings } from "@/lib/settings-context";
import type { Schedule, Slot } from "@/lib/types";
import { useFormat } from "@/lib/use-format";
import { useScheduleText } from "@/lib/use-schedule";
import { vars } from "@/lib/vars";

const FIRST: Slot = { days: [0, 1, 2, 3, 4], from: "08:00", to: "20:00" };
const NEXT: Slot = { days: [5, 6], from: "09:00", to: "23:00" };
const HOUR_S = 3600;

/** One bar per day, filled while the Internet is on, with a line for now. */
export function WeekPicture({ schedule }: { schedule: Schedule }) {
  const { t } = useI18n();
  const names = useFormat().days("short");
  const { summary } = useScheduleText();
  const now = nowIn(useSettings().settings.timezone);
  return (
    <div className="wk" role="img" aria-label={t("hours.week", { summary: summary(schedule) })}>
      <div className="wk__x" aria-hidden="true">{[0, 6, 12, 18, 24].map((h) => <span key={h}>{h}</span>)}</div>
      {perDay(schedule).map((spans, d) => (
        <div key={d} className={d === now.day ? "wk__r is-now" : "wk__r"} aria-hidden="true">
          <span>{names[d]}</span>
          <span className="wk__b">
            {spans.map(([a, b]) => <i key={`${a}-${b}`} {...vars({ left: `${a / 14.4}%`, width: `${(b - a) / 14.4}%` })} />)}
            {d === now.day && <b {...vars({ left: `${now.minute / 14.4}%` })} />}
          </span>
        </div>
      ))}
    </div>
  );
}

function lease(seconds: number, t: T): string {
  return seconds % HOUR_S === 0 ? t("hours.leaseH", { n: seconds / HOUR_S }) : t("hours.leaseMin", { n: Math.round(seconds / 60) });
}

/** Why the hours arrive late, or do not arrive: lease time, dry-run, a provider that cannot apply them. */
function Notes({ of, saved, editing }: { of: "groups" | "guests"; saved: boolean; editing: boolean }) {
  const { t, rich } = useI18n();
  const { features } = useFeatures();
  const dhcp = features?.providers?.dhcp;
  const hours = features?.hours;
  if (!features) return null;
  if (!dhcp) return editing ? <Note tone="warn">{t("hours.noProvider")}</Note> : null;
  if (hours && !hours[of]) {
    return <Note tone="warn"><b>{t("hours.unsupportedTitle")}</b> {t(saved ? "hours.unsupportedSaved" : "hours.unsupportedNew", { provider: dhcp.label })}</Note>;
  }
  if (!editing || !hours) return null;
  const s = hours.lease_s;
  let text: ReactNode = t("hours.noteLeaseUnknown");
  if (s !== null) {
    const values = { lease: lease(s, t), half: lease(s / 2, t) };
    text = s > HOUR_S ? rich("hours.noteLease", { ...values, link: <Link href="/settings#providers">{t("hours.noteLink")}</Link> }) : t("hours.noteLeaseShort", values);
  }
  return (
    <>
      <Note>{text}</Note>
      {hours.dry_run && <Note tone="warn"><b>{t("hours.dryTitle")}</b> {t("hours.dryText")}</Note>}
    </>
  );
}

function SlotFields({ slot, index, onChange, onRemove, disabled }: { slot: Slot; index: number; onChange: (slot: Slot) => void; onRemove: () => void; disabled: boolean }) {
  const { t } = useI18n();
  const format = useFormat();
  const { time } = useScheduleText();
  const [short, long] = [format.days("narrow"), format.days("long")];
  const problem = slotProblem(slot);
  return (
    <fieldset className="slot" disabled={disabled}>
      <legend className="vh">{t("hours.slot", { n: index + 1 })}</legend>
      <div className="days" role="group" aria-label={t("hours.days")}>
        {short.map((name, d) => (
          <button key={d} type="button" aria-pressed={slot.days.includes(d)} aria-label={long[d]} onClick={() => onChange({ ...slot, days: toggleDay(slot.days, d) })}>{name}</button>
        ))}
      </div>
      <div className="slot__t">
        <label className="fld">{t("hours.from")}<input className="input num" type="time" required value={slot.from} onChange={(e) => onChange({ ...slot, from: e.target.value.slice(0, 5) })} /></label>
        <label className="fld">{t("hours.to")}<input className="input num" type="time" required value={slot.to} onChange={(e) => onChange({ ...slot, to: e.target.value.slice(0, 5) })} /></label>
        <button type="button" className="xb xb--icon" aria-label={t("hours.removeSlot", { n: index + 1 })} onClick={onRemove}><Icon name="close" /></button>
      </div>
      <p className="slot__n">
        {problem ? <span className="err" role="alert">{t(problem === "days" ? "hours.pickDay" : "hours.pickTimes")}</span>
          : isWholeDay(slot) ? t("hours.wholeDay") : isOvernight(slot) ? t("hours.overnight", { time: time(slot.to) }) : ""}
      </p>
    </fieldset>
  );
}

/** When the Internet is on for a group or for the guests, the same on desktop and phone. `saved`: the hours Janus has now. */
export function HoursEditor({ value, saved, of, color, onChange }: {
  value: Schedule; saved: Schedule | undefined; of: "groups" | "guests"; color: string; onChange: (value: Schedule) => void;
}) {
  const { t } = useI18n();
  const canEdit = useCanEdit();
  const { features } = useFeatures();
  const { settings } = useSettings();
  const root = useRef<HTMLDivElement>(null);
  const last = useRef<Schedule>(value ?? saved ?? null);
  const unsupported = Boolean(features?.providers?.dhcp && features.hours && !features.hours[of]);

  const set = (next: Schedule) => { if (next) last.current = next; onChange(next); };
  const focus = (selector: string) => window.setTimeout(() => root.current?.querySelector<HTMLElement>(selector)?.focus());
  const slots = value ?? [];
  function remove(index: number) {
    const next = slots.filter((_, i) => i !== index);
    if (!next.length) last.current = null;
    set(next.length ? next : null);
    focus(next.length ? "[data-add]" : '[role="radio"][aria-checked="true"]');
  }

  return (
    <div className="hrs" ref={root}>
      <RadioGroup<"always" | "some">
        label={t("hours.mode")}
        className="seg3"
        value={value ? "some" : "always"}
        options={[{ value: "always", label: t("hours.modeAlways") }, { value: "some", label: t("hours.modeSome"), disabled: unsupported && !saved && !value }]}
        onChange={(mode) => set(mode === "some" ? value ?? last.current ?? [FIRST] : null)}
      />
      {value && (
        <>
          <div className="slots">
            {slots.map((slot, i) => <SlotFields key={i} slot={slot} index={i} disabled={!canEdit} onChange={(s) => set(slots.map((x, k) => (k === i ? s : x)))} onRemove={() => remove(i)} />)}
          </div>
          <button
            type="button" className="xb" data-add disabled={!canEdit || slots.length >= MAX_SLOTS}
            onClick={() => { set([...slots, NEXT]); focus(".slot:last-child .days button"); }}
          >
            {t("hours.addSlot")}
          </button>
          <div {...colorProps(color)}><WeekPicture schedule={value.filter((s) => slotProblem(s) !== "times")} /></div>
          <p className="slot__n">{t("hours.outside", { tz: settings.timezone })}</p>
        </>
      )}
      <Notes of={of} saved={Boolean(saved)} editing={value !== null} />
    </div>
  );
}
