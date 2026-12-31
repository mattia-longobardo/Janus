"use client";

import clsx from "clsx";
import {
  createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type PointerEvent, type ReactNode,
} from "react";

import { Btn } from "@/components/kit/basics";
import { Icon } from "@/components/icons";
import { useT } from "@/lib/i18n";

/** A native modal <dialog>, open while it is mounted: the browser traps the focus, Esc closes, focus goes back to its opener. */
function useModal(onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal?.();
    // Strict mode closes and opens it again: that first "close" arrives late and must not count.
    const onEnd = () => { if (!dialog.open) close.current(); };
    dialog.addEventListener("close", onEnd);
    return () => {
      dialog.removeEventListener("close", onEnd);
      if (dialog.open) dialog.close();
    };
  }, []);
  return ref;
}

/** Desktop dialog (also used on the phone for confirmations). `onClose` runs for Esc, Cancel and a click outside. */
export function Modal({ title, onClose, children, footer, className }: { title: string; onClose: () => void; children?: ReactNode; footer?: ReactNode; className?: string }) {
  const id = useId();
  const ref = useModal(onClose);
  return (
    <dialog ref={ref} className={clsx("cfm", className)} aria-labelledby={id} onClick={(e) => e.target === ref.current && ref.current.close()}>
      <h2 id={id}>{title}</h2>
      {children}
      {footer && <div className="cfm__f">{footer}</div>}
    </dialog>
  );
}

/** Phone bottom sheet: drag its top down more than 80 px, tap outside or Esc to close. `full` covers the screen. */
export function Sheet({ title, onClose, children, full = false }: { title: string; onClose: () => void; children: ReactNode; full?: boolean }) {
  const t = useT();
  const id = useId();
  const ref = useModal(onClose);
  const from = useRef<number | null>(null);
  const move = (y: number) => ref.current?.style.setProperty("transform", y ? `translateY(${y}px)` : "");
  function onDown(e: PointerEvent) {
    if (full || (e.target as HTMLElement).closest("button")) return;
    from.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function onUp(e: PointerEvent) {
    if (from.current === null) return;
    const dy = e.clientY - from.current;
    from.current = null;
    move(0);
    if (dy > 80) ref.current?.close();
  }
  return (
    <dialog ref={ref} className={clsx("sheet", full && "sheet--full")} aria-labelledby={id} onClick={(e) => e.target === ref.current && ref.current.close()}>
      <div
        className="sheet__top"
        onPointerDown={onDown}
        onPointerMove={(e) => from.current !== null && move(Math.max(0, e.clientY - from.current))}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        {!full && <span className="sheet__g" aria-hidden="true" />}
        <div className="sheet__h">
          <h2 id={id}>{title}</h2>
          <button type="button" className="ib" aria-label={t("common.close")} onClick={() => ref.current?.close()}><Icon name="close" /></button>
        </div>
      </div>
      {children}
    </dialog>
  );
}

export type PickOption = { value: string; label: string; small?: string; lead?: ReactNode };
export type ActionOption = { value: string; label: string; danger?: boolean };
export type ConfirmOptions = { title: string; text?: ReactNode; action: string; danger?: boolean };

export interface Dialogs {
  /** Asks before a destructive or far-reaching change. */
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  /** Phone: one choice from a sheet; null when dismissed. */
  pick: (title: string, options: PickOption[], current?: string | null) => Promise<string | null>;
  /** Phone: a list of commands, the destructive one last. */
  actions: (title: string, options: ActionOption[]) => Promise<string | null>;
  /** 5 seconds at the bottom, with Undo when `undo` is given. */
  toast: (text: string, undo?: () => void) => void;
}

const DialogsContext = createContext<Dialogs>({
  confirm: async () => true, pick: async () => null, actions: async () => null, toast: () => {},
});

export const useDialogs = () => useContext(DialogsContext);

type Open =
  | { kind: "confirm"; id: number; options: ConfirmOptions; done: (value: boolean) => void }
  | { kind: "pick"; id: number; title: string; options: PickOption[]; current?: string | null; done: (value: string | null) => void }
  | { kind: "actions"; id: number; title: string; options: ActionOption[]; done: (value: string | null) => void };
type Omitted<U> = U extends unknown ? Omit<U, "id" | "done"> : never;

export function DialogsProvider({ children }: { children: ReactNode }) {
  const t = useT();
  const [open, setOpen] = useState<Open[]>([]);
  const [toastState, setToast] = useState<{ id: number; text: string; undo?: () => void } | null>(null);
  const next = useRef(0);

  useEffect(() => {
    if (!toastState) return;
    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toastState]);

  const ask = useCallback(<V,>(item: Omitted<Open>) => new Promise<V>((resolve) => {
    const id = ++next.current;
    const done = (value: V) => { setOpen((list) => list.filter((o) => o.id !== id)); resolve(value); };
    setOpen((list) => [...list, { ...item, id, done } as unknown as Open]);
  }), []);

  const value = useMemo<Dialogs>(() => ({
    confirm: (options) => ask<boolean>({ kind: "confirm", options }),
    pick: (title, options, current) => ask<string | null>({ kind: "pick", title, options, current }),
    actions: (title, options) => ask<string | null>({ kind: "actions", title, options }),
    toast: (text, undo) => setToast({ id: ++next.current, text, undo }),
  }), [ask]);

  return (
    <DialogsContext.Provider value={value}>
      {children}
      <div className="m m--host">
        {open.map((o) => o.kind === "confirm" ? <ConfirmDialog key={o.id} {...o.options} onDone={o.done} /> : <ChoiceSheet key={o.id} item={o} />)}
        <div className="toast" role="status" aria-live="polite" hidden={!toastState}>
          <span>{toastState?.text}</span>
          {toastState?.undo && <button type="button" onClick={() => { const { undo } = toastState; setToast(null); undo?.(); }}>{t("common.undo")}</button>}
        </div>
      </div>
    </DialogsContext.Provider>
  );
}

function ConfirmDialog({ title, text, action, danger, onDone }: ConfirmOptions & { onDone: (value: boolean) => void }) {
  const t = useT();
  return (
    <Modal
      title={title}
      onClose={() => onDone(false)}
      footer={<>
        <Btn onClick={() => onDone(false)}>{t("common.cancel")}</Btn>
        <Btn kind={danger ? "danger-solid" : "primary"} onClick={() => onDone(true)}>{action}</Btn>
      </>}
    >
      {typeof text === "string" ? <p>{text}</p> : text && <div className="cfm__b">{text}</div>}
    </Modal>
  );
}

function ChoiceSheet({ item }: { item: Extract<Open, { kind: "pick" | "actions" }> }) {
  const list = useRef<HTMLUListElement>(null);
  const pick = item.kind === "pick";
  useEffect(() => {
    const el = list.current;
    (el?.querySelector<HTMLElement>('[aria-checked="true"]') ?? el?.querySelector<HTMLElement>("button"))?.focus();
  }, []);
  return (
    <Sheet title={item.title} onClose={() => item.done(null)}>
      <ul ref={list} className="list" role={pick ? "radiogroup" : undefined} aria-label={pick ? item.title : undefined}>
        {item.options.map((o) => (
          <li key={o.value} role={pick ? "presentation" : undefined}>
            <button
              type="button"
              className={clsx("opt", "danger" in o && o.danger && "is-danger")}
              role={pick ? "radio" : undefined}
              aria-checked={pick ? o.value === (item as { current?: string | null }).current : undefined}
              onClick={() => item.done(o.value)}
            >
              {"lead" in o && o.lead}
              <span>{o.label}{"small" in o && o.small && <small>{o.small}</small>}</span>
              {pick && <Icon name="check" className="ok" />}
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
