"use client";

import { useId, type ReactNode } from "react";

import { badRule, type HoursRule } from "@/components/groups/draft";
import { Switch, TextField } from "@/components/kit/basics";
import { useCanEdit } from "@/lib/can-edit";
import { useT } from "@/lib/i18n";

export function useHoursError(): (rule: HoursRule, max?: number) => string | undefined {
  const t = useT();
  return (rule, max) => (!badRule(rule, max) ? undefined : max ? t("groups.badHours", { max }) : t("groups.badHoursMin"));
}

/** Desktop: an optional rule in hours on one line, its switch and the number. */
export function RuleField({ label, rule, onChange, max, hint }: { label: string; rule: HoursRule; onChange: (rule: HoursRule) => void; max?: number; hint?: ReactNode }) {
  const t = useT();
  const id = useId();
  const canEdit = useCanEdit();
  const error = useHoursError()(rule, max);
  const help = error ?? hint;
  return (
    <div className="hr">
      <Switch label={label} checked={rule.on} onChange={(on) => onChange({ ...rule, on })} />
      <div className="fld">
        <span className="unit">
          <input
            className="input num" type="number" min={1} max={max} step={1} inputMode="numeric" aria-label={t("groups.hoursOf", { rule: label })}
            aria-invalid={error ? true : undefined} aria-describedby={help ? id : undefined}
            disabled={!rule.on || !canEdit} value={rule.hours} onChange={(e) => onChange({ ...rule, hours: e.target.value })}
          />
          <i aria-hidden="true">{t("common.hoursUnit")}</i>
        </span>
        {help && <small id={id} className={error ? "err" : undefined}>{help}</small>}
      </div>
    </div>
  );
}

/** First and last address of a group or of the guest pool. */
export function RangeFields({ start, end, onStart, onEnd, startError, endError, placeholder, required = true }: {
  start: string; end: string; onStart: (value: string) => void; onEnd: (value: string) => void; startError?: string; endError?: string; placeholder?: string; required?: boolean;
}) {
  const t = useT();
  const common = { inputMode: "decimal", spellCheck: false, autoComplete: "off", className: "num", required } as const;
  return (
    <div className="two">
      <TextField label={t("groups.from")} value={start} onChange={(e) => onStart(e.target.value)} error={startError} placeholder={placeholder} {...common} />
      <TextField label={t("groups.to")} value={end} onChange={(e) => onEnd(e.target.value)} error={endError} {...common} />
    </div>
  );
}
