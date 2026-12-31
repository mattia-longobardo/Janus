"use client";

import { useState, type FormEvent, type ReactNode } from "react";

import { badRange, ruleValue, toRule, type PoolField } from "@/components/groups/draft";
import { LookFields } from "@/components/groups/look";
import { RangeFields, useHoursError } from "@/components/groups/rule-field";
import { Btn, Switch, TextField } from "@/components/kit/basics";
import { Sheet } from "@/components/kit/dialogs";
import { Note } from "@/components/kit/states";
import { useT } from "@/lib/i18n";

/** What a save answers: null when it worked (the sheet closes), or the reason, with the field when the API names it. */
export type SaveResult = { text: string; field?: PoolField } | null;

/** A form's ref: showModal() then focuses its first field and not the Close button (React does not write the autofocus attribute). */
export function focusFirst(form: HTMLFormElement | null) {
  form?.querySelector("input.input:enabled")?.setAttribute("autofocus", "");
}

function FormSheet({ title, onClose, onSave, disabled, error, children }: {
  title: string; onClose: () => void; onSave: () => Promise<SaveResult>; disabled?: boolean; error?: (result: SaveResult) => void; children: ReactNode;
}) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<SaveResult>(null);
  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (disabled) return;
    setBusy(true);
    const result = await onSave();
    setBusy(false);
    setFailed(result);
    error?.(result);
    if (!result) onClose();
  }
  return (
    <Sheet title={title} onClose={onClose}>
      <form ref={focusFirst} className="sheet__b sform" onSubmit={onSubmit} noValidate>
        {children}
        {failed && !failed.field && <Note tone="down">{failed.text}</Note>}
        <Btn kind="primary" type="submit" write busy={busy} disabled={disabled}>{t("common.save")}</Btn>
      </form>
    </Sheet>
  );
}

/** An optional rule in hours: a switch and a number. */
export function HoursSheet({ title, label, value, fallback, max, hint, onSave, onClose }: {
  title: string; label: string; value: number | null; fallback: number; max?: number; hint?: ReactNode; onSave: (hours: number | null) => Promise<SaveResult>; onClose: () => void;
}) {
  const t = useT();
  const [rule, setRule] = useState(() => toRule(value, fallback));
  const error = useHoursError()(rule, max);
  return (
    <FormSheet title={title} onClose={onClose} disabled={Boolean(error)} onSave={() => onSave(ruleValue(rule))}>
      <Switch label={label} checked={rule.on} onChange={(on) => setRule({ ...rule, on })} />
      <TextField
        label={t("groups.hours")} type="number" inputMode="numeric" min={1} max={max} unit={t("common.hoursUnit")} className="num" value={rule.hours} disabled={!rule.on}
        onChange={(e) => setRule({ ...rule, hours: e.target.value })} error={error} hint={hint}
      />
    </FormSheet>
  );
}

export function NameSheet({ value, onSave, onClose }: { value: string; onSave: (name: string) => Promise<SaveResult>; onClose: () => void }) {
  const t = useT();
  const [name, setName] = useState(value);
  return (
    <FormSheet title={t("groups.name")} onClose={onClose} disabled={!name.trim()} onSave={() => onSave(name.trim())}>
      <TextField label={t("groups.name")} value={name} maxLength={64} required autoComplete="off" onChange={(e) => setName(e.target.value)} />
    </FormSheet>
  );
}

export function RangeSheet({ title, start, end, note, optional = false, onSave, onClose }: {
  title: string; start: string; end: string; note: string; optional?: boolean; onSave: (start: string, end: string) => Promise<SaveResult>; onClose: () => void;
}) {
  const t = useT();
  const [from, setFrom] = useState(start);
  const [to, setTo] = useState(end);
  const [failed, setFailed] = useState<SaveResult>(null);
  // The API explains a half-filled pool; a group always needs both ends.
  const wrong = badRange(from, to) && !(optional && (!from.trim() || !to.trim()));
  return (
    <FormSheet title={title} onClose={onClose} disabled={wrong} error={setFailed} onSave={() => onSave(from.trim(), to.trim())}>
      <RangeFields
        start={from} end={to} onStart={setFrom} onEnd={setTo} required={!optional}
        startError={failed?.field === "guest_start" ? failed.text : undefined}
        endError={failed?.field === "guest_end" ? failed.text : wrong && from && to ? t("groups.badRange") : undefined}
      />
      <Note>{note}</Note>
    </FormSheet>
  );
}

export function LookSheet({ color, icon, onSave, onClose }: { color: string; icon: string; onSave: (color: string, icon: string) => Promise<SaveResult>; onClose: () => void }) {
  const t = useT();
  const [look, setLook] = useState({ color, icon });
  return (
    <FormSheet title={t("groups.look")} onClose={onClose} onSave={() => onSave(look.color, look.icon)}>
      <LookFields {...look} onColor={(c) => setLook({ ...look, color: c })} onIcon={(i) => setLook({ ...look, icon: i })} />
    </FormSheet>
  );
}
