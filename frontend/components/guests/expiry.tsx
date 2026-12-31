"use client";

import { useState } from "react";

import { Segmented } from "@/components/kit/basics";
import { describeRules, PRESETS, todayIn } from "@/lib/guests";
import { useT } from "@/lib/i18n";
import { usePhone } from "@/lib/layout";
import { useSettings } from "@/lib/settings-context";
import type { ExpiryInput, Guest, GuestRules } from "@/lib/types";

type Mode = "" | `${number}` | "date" | "none";

/**
 * Clearing a guest's own expiry hands it back to the general rules, so "Never" only exists while both rules are off;
 * otherwise the same choice reads "General rule (…)". Nothing is emitted until the user picks something, and a guest
 * with its own expiry starts with no option selected (the parent keeps it unchanged).
 */
export function GuestExpiry({ value, rules, onChange }: {
  value?: Pick<Guest, "guest_expires_at">; rules?: GuestRules; onChange: (input: ExpiryInput) => void;
}) {
  const t = useT();
  const phone = usePhone();
  const { settings } = useSettings();
  const rule = describeRules(rules, t);
  const [mode, setMode] = useState<Mode>(value?.guest_expires_at ? "" : "none");
  const [date, setDate] = useState("");
  const options: { value: Mode; label: string }[] = [
    ...PRESETS.map((p) => ({ value: `${p.hours}` as Mode, label: t(p.key) })),
    { value: "date", label: t("guests.pickDate") },
    { value: "none", label: rule ? t("guests.general", { rule }) : t("common.never") },
  ];

  function pick(next: Mode) {
    setMode(next);
    if (next === "none") onChange({ clear_expiry: true });
    else if (next === "date") onChange(date ? { expires_on: date } : {});
    else if (next) onChange({ expires_in_hours: Number(next) });
  }

  return (
    <div className="expiry">
      {phone ? (
        <div className="chips chips--wrap" role="group" aria-label={t("guests.duration")}>
          {options.map((o) => <button key={o.value} type="button" className="chip" aria-pressed={o.value === mode} onClick={() => pick(o.value)}>{o.label}</button>)}
        </div>
      ) : <Segmented<Mode> label={t("guests.duration")} value={mode} options={options} onChange={pick} />}
      {mode === "date" && (
        <input
          type="date"
          className="input num"
          aria-label={t("guests.date")}
          min={todayIn(settings.timezone)}
          value={date}
          onChange={(e) => {
            setDate(e.target.value);
            onChange(e.target.value ? { expires_on: e.target.value } : {});
          }}
        />
      )}
    </div>
  );
}
