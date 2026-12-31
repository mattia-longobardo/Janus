"use client";

import { useId, useState, type InputHTMLAttributes, type ReactNode } from "react";

import { useT } from "@/lib/i18n";

/** Password with a Show button. `hint` is announced when it changes (length, mismatch). */
export function PasswordField({ label, hint, tone, invalid, ...props }: { label: string; hint?: ReactNode; tone?: "err" | "ok-t"; invalid?: boolean } & InputHTMLAttributes<HTMLInputElement>) {
  const t = useT();
  const id = useId();
  const [shown, setShown] = useState(false);
  return (
    <div className="fld">
      <label htmlFor={id}>{label}</label>
      <span className="pwd">
        <input id={id} className="input" required {...props} type={shown ? "text" : "password"} aria-invalid={invalid || undefined} aria-describedby={hint === undefined ? undefined : `${id}-h`} />
        <button type="button" aria-pressed={shown} aria-label={t("auth.showPassword", { field: label })} onClick={() => setShown(!shown)}>{t(shown ? "common.hide" : "common.show")}</button>
      </span>
      {hint !== undefined && <small id={`${id}-h`} aria-live="polite" className={tone}>{hint}</small>}
    </div>
  );
}
