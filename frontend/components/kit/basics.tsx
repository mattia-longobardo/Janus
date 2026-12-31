"use client";

import clsx from "clsx";
import Link from "next/link";
import {
  useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type KeyboardEvent, type ReactNode, type SelectHTMLAttributes,
} from "react";

import { Icon, type UiName } from "@/components/icons";
import { useCanEdit } from "@/lib/can-edit";
import { useT } from "@/lib/i18n";
import { usePhone } from "@/lib/layout";
import type { State } from "@/lib/status";

/** Status: a square and a word, never colour alone. */
export function Status({ state, children }: { state: State; children: ReactNode }) {
  return <span className="st" data-s={state}>{children}</span>;
}

export function Tag({ tone, children }: { tone?: "warn" | "down"; children: ReactNode }) {
  const phone = usePhone();
  return <span className={clsx(phone ? "tag" : "tag2", tone && `is-${tone}`)}>{children}</span>;
}

type BtnKind = "primary" | "quiet" | "ghost" | "danger" | "danger-solid";
const DESKTOP: Record<BtnKind, string> = {
  primary: "btn--primary", quiet: "btn--quiet", ghost: "btn--ghost", danger: "btn--quiet is-danger", "danger-solid": "btn--danger",
};
const PHONE: Record<BtnKind, string> = { primary: "b--p", quiet: "b--s", ghost: "b--g", danger: "b--d", "danger-solid": "b--dp" };

export type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  kind?: BtnKind;
  size?: "sm";
  busy?: boolean;
  /** This button changes something: disabled for a read-only account. */
  write?: boolean;
  icon?: UiName;
};

export function useBtnClass(kind: BtnKind = "quiet", size?: "sm"): string {
  const phone = usePhone();
  return phone ? clsx("b", PHONE[kind]) : clsx("btn", DESKTOP[kind], size === "sm" ? "btn--sm" : "btn--sq");
}

export function Btn({ kind, size, busy = false, write = false, icon, className, disabled, children, type = "button", ...props }: BtnProps) {
  const canEdit = useCanEdit();
  return (
    <button
      type={type}
      className={clsx(useBtnClass(kind, size), className)}
      disabled={disabled || busy || (write && !canEdit)}
      aria-busy={busy || undefined}
      {...props}
    >
      {busy ? <span className="spin" aria-hidden="true" /> : icon && <Icon name={icon} />}
      {children}
    </button>
  );
}

export function LinkBtn({ kind, size, className, children, href, icon }: { kind?: BtnKind; size?: "sm"; className?: string; children: ReactNode; href: string; icon?: UiName }) {
  return <Link href={href} className={clsx(useBtnClass(kind, size), className)}>{icon && <Icon name={icon} />}{children}</Link>;
}

export function Switch({ checked, onChange, label, hint, disabled, write = true, labelledBy }: {
  checked: boolean; onChange: (value: boolean) => void; label?: string; hint?: ReactNode; disabled?: boolean; write?: boolean; labelledBy?: string;
}) {
  const id = useId();
  const canEdit = useCanEdit();
  const control = (
    <button
      type="button"
      role="switch"
      className="sw2"
      aria-checked={checked}
      aria-labelledby={labelledBy ?? (label ? `${id}-l` : undefined)}
      aria-describedby={hint ? `${id}-h` : undefined}
      disabled={disabled || (write && !canEdit)}
      onClick={() => onChange(!checked)}
    />
  );
  if (!label) return control;
  return (
    <div className="swr">
      <span><b id={`${id}-l`}>{label}</b>{hint && <small id={`${id}-h`}>{hint}</small>}</span>
      {control}
    </div>
  );
}

/** Label, control and one line of help or error below it, tied together for screen readers. */
export function Field({ label, hint, error, unit, className, children }: {
  label: ReactNode; hint?: ReactNode; error?: ReactNode; unit?: string; className?: string;
  children: (props: { id: string; "aria-describedby"?: string; "aria-invalid"?: true }) => ReactNode;
}) {
  const id = useId();
  const help = error || hint;
  const control = children({ id, "aria-describedby": help ? `${id}-h` : undefined, "aria-invalid": error ? true : undefined });
  return (
    <div className={clsx("fld", className)}>
      <label htmlFor={id}>{label}</label>
      {unit ? <span className="unit">{control}<i aria-hidden="true">{unit}</i></span> : control}
      {help && <small id={`${id}-h`} className={error ? "err" : undefined}>{help}</small>}
    </div>
  );
}

type FieldOwn = { label: ReactNode; hint?: ReactNode; error?: ReactNode; unit?: string; fieldClass?: string; write?: boolean };

export function TextField({ label, hint, error, unit, fieldClass, write = true, className, disabled, ...props }: FieldOwn & InputHTMLAttributes<HTMLInputElement>) {
  const canEdit = useCanEdit();
  return (
    <Field label={label} hint={hint} error={error} unit={unit} className={fieldClass}>
      {(a) => <input className={clsx("input", className)} disabled={disabled || (write && !canEdit)} {...a} {...props} />}
    </Field>
  );
}

export function SelectField({ label, hint, error, fieldClass, write = true, className, disabled, children, ...props }: FieldOwn & SelectHTMLAttributes<HTMLSelectElement>) {
  const canEdit = useCanEdit();
  return (
    <Field label={label} hint={hint} error={error} className={fieldClass}>
      {(a) => <select className={clsx("input", className)} disabled={disabled || (write && !canEdit)} {...a} {...props}>{children}</select>}
    </Field>
  );
}

/** Radio buttons that look like something else: one Tab stop, arrows move and choose (WAI-ARIA radio group). */
export function RadioGroup<V extends string>({ label, value, options, onChange, className, disabled, write = true, render }: {
  label: string; value: V | null; options: readonly { value: V; label: string; disabled?: boolean }[]; onChange: (value: V) => void;
  className?: string; disabled?: boolean; write?: boolean;
  render?: (option: { value: V; label: string }) => { children?: ReactNode; props?: Record<string, unknown> };
}) {
  const group = useRef<HTMLDivElement>(null);
  const canEdit = useCanEdit();
  const off = disabled || (write && !canEdit);
  const enabled = options.filter((o) => !o.disabled);
  const stop = enabled.some((o) => o.value === value) ? value : enabled[0]?.value;
  function onKey(e: KeyboardEvent) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step || !enabled.length) return;
    e.preventDefault();
    const at = enabled.findIndex((o) => o.value === stop);
    const next = enabled[(at + step + enabled.length) % enabled.length];
    onChange(next.value);
    group.current?.querySelector<HTMLElement>(`[data-v="${CSS.escape(next.value)}"]`)?.focus();
  }
  return (
    <div ref={group} role="radiogroup" aria-label={label} className={className} onKeyDown={onKey}>
      {options.map((o) => {
        const own = render?.(o);
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            data-v={o.value}
            aria-checked={o.value === value}
            tabIndex={o.value === stop ? 0 : -1}
            disabled={off || o.disabled}
            onClick={() => onChange(o.value)}
            {...own?.props}
          >
            {own?.children ?? o.label}
          </button>
        );
      })}
    </div>
  );
}

/** A small set of views or filters on one line: toggle buttons, one pressed. */
export function Segmented<V extends string>({ label, value, options, onChange }: {
  label: string; value: V; options: readonly { value: V; label: ReactNode }[]; onChange: (value: V) => void;
}) {
  return (
    <div className="seg2" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

/** Search box with its icon; the label is for screen readers. */
export function SearchBox({ value, onChange, label, placeholder }: { value: string; onChange: (value: string) => void; label: string; placeholder: string }) {
  return (
    <div className="srch">
      <label>
        <Icon name="search" />
        <span className="vh">{label}</span>
        <input className="input" type="search" enterKeyHint="search" autoComplete="off" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      </label>
    </div>
  );
}

export function Pager({ page, pages, onPage, first, last, total }: { page: number; pages: number; onPage: (page: number) => void; first: number; last: number; total: number }) {
  const t = useT();
  return (
    <div className="pager">
      <span className="num">{t("common.pageOf", { first, last, total })}</span>
      <button type="button" className="xb xb--icon" aria-label={t("common.previousPage")} disabled={page === 0} onClick={() => onPage(page - 1)}><Icon name="back" /></button>
      <button type="button" className="xb xb--icon" aria-label={t("common.nextPage")} disabled={page >= pages - 1} onClick={() => onPage(page + 1)}><Icon name="chevron" /></button>
    </div>
  );
}
