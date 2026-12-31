"use client";

import clsx from "clsx";
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";

import { Icon } from "@/components/icons";
import { useCanEdit } from "@/lib/can-edit";
import { useT } from "@/lib/i18n";

/** Small button inside a form, the same on both layouts. */
export function FormBtn({ tone, write = true, busy, disabled, className, children, ...props }: {
  tone?: "p" | "d" | "link"; write?: boolean; busy?: boolean;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const canEdit = useCanEdit();
  return (
    <button type="button" className={clsx("xb", tone && `xb--${tone}`, className)} disabled={disabled || busy || (write && !canEdit)} aria-busy={busy || undefined} {...props}>
      {busy && <span className="spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

/** A titled piece of a section, with its state on the right. */
export function Block({ title, state, children }: { title?: string; state?: ReactNode; children: ReactNode }) {
  return (
    <div className="blk">
      {title && <div className="acts2"><h3>{title}</h3><span className="sp" />{state}</div>}
      {children}
    </div>
  );
}

/** Row that opens: a user, an OIDC provider, a maintenance window. */
export function Fold({ title, sub, tags, open = false, children }: { title: ReactNode; sub?: ReactNode; tags?: ReactNode; open?: boolean; children: ReactNode }) {
  const [isOpen, setOpen] = useState(open);
  return (
    <details className="acc" open={isOpen} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary><Icon name="chevron" /><span className="acc__n"><b>{title}</b>{sub && <small>{sub}</small>}</span>{tags}</summary>
      <div className="acc__b">{children}</div>
    </details>
  );
}

/**
 * A saved secret: the API only says whether it is set. `value`: undefined keeps it, "" clears it, text replaces it.
 * Remount it with a `key` after saving, to go back to "set / not set".
 * `again`: its destination changed, so the server drops the saved one and it must be typed again (says why).
 */
export function SecretField({ label, isSet, value, onChange, again, hint }: {
  label: string; isSet: boolean; value: string | undefined; onChange: (value: string | undefined) => void; again?: string | false; hint?: ReactNode;
}) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const must = Boolean(again) && isSet;
  const edit = editing || must;
  const cleared = value === "" && !edit;
  useEffect(() => { if (editing) input.current?.focus(); }, [editing]);

  return (
    <div className="secret" role="group" aria-label={label}>
      <span>{label}</span>
      <div className="secret__r">
        {edit ? (
          <>
            <input ref={input} className="input" type="password" autoComplete="new-password" aria-label={label} required={must} aria-invalid={must && !value ? true : undefined}
              value={value ?? ""} onChange={(e) => onChange(e.target.value === "" ? undefined : e.target.value)} />
            {!must && <FormBtn onClick={() => { setEditing(false); onChange(undefined); }}>{t("common.cancel")}</FormBtn>}
          </>
        ) : cleared ? (
          <>
            <span className="secret__v is-off">{t("settings.secret.cleared")}</span>
            <FormBtn onClick={() => onChange(undefined)}>{t("common.undo")}</FormBtn>
          </>
        ) : (
          <>
            <span className={clsx("secret__v", !isSet && "is-off")}>{isSet && <i aria-hidden="true">••••••</i>}{t(isSet ? "settings.secret.set" : "settings.secret.unset")}</span>
            <FormBtn aria-label={t(isSet ? "settings.secret.replaceOf" : "settings.secret.enterOf", { field: label })} onClick={() => setEditing(true)}>{t(isSet ? "settings.secret.replace" : "settings.secret.enter")}</FormBtn>
            {isSet && <FormBtn tone="link" aria-label={t("settings.secret.clearOf", { field: label })} onClick={() => onChange("")}>{t("settings.secret.clear")}</FormBtn>}
          </>
        )}
      </div>
      {must ? <small className="err">{again}</small> : hint && <small>{hint}</small>}
    </div>
  );
}

/** Like the server compares addresses: a trailing slash or upper case is not another destination. */
export function sameUrl(a: unknown, b: unknown): boolean {
  const norm = (v: unknown) => String(v ?? "").trim().replace(/\/+$/, "").toLowerCase();
  return norm(a) === norm(b);
}
