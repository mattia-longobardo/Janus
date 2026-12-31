"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";

import { useDialogs } from "@/components/kit/dialogs";
import { errorText } from "@/lib/api";
import { useT } from "@/lib/i18n";

/** One group of fields saved with one request. `changes` 0: nothing to save. */
export interface FormPart {
  changes: number;
  save: () => Promise<void>;
  reset: () => void;
}

interface Registry {
  parts: RefObject<Map<string, FormPart>>;
  changed: () => void;
  errors: Record<string, string>;
}

const FormContext = createContext<Registry | null>(null);

/** Marks what acts at once (users, passwords): the save bar neither checks nor sends it. */
export const NOW = { "data-now": "" };

/** Adds a part to the save bar; returns why its last save failed. */
export function useFormPart(id: string, part: FormPart): string | undefined {
  const registry = useContext(FormContext);
  useEffect(() => {
    if (!registry) return;
    registry.parts.current.set(id, part);
    registry.changed();
  });
  useEffect(() => {
    const parts = registry?.parts.current;
    return () => { parts?.delete(id); };
  }, [id, registry?.parts]);
  return registry?.errors[id];
}

export interface SaveState { changes: number; busy: boolean; save: () => void; reset: () => void }

/**
 * Collects the parts of the page. Saving sends only the changed ones, in the order given by `order`, and stops at the
 * first refusal, which is shown inside its own part.
 */
export function SettingsForm({ order, bar, children }: { order: readonly string[]; bar: (state: SaveState) => ReactNode; children: ReactNode }) {
  const t = useT();
  const { toast, confirm } = useDialogs();
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const parts = useRef(new Map<string, FormPart>());
  const [changes, setChanges] = useState(0);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const changed = useCallback(() => setChanges([...parts.current.values()].reduce((n, p) => n + p.changes, 0)), []);
  const registry = useMemo(() => ({ parts, changed, errors }), [changed, errors]);

  async function save() {
    const bad = [...(box.current?.querySelectorAll<HTMLInputElement>("input, select, textarea") ?? [])].find((el) => !el.closest("[data-now]") && !el.checkValidity());
    if (bad) {
      const details = bad.closest("details");
      if (details) details.open = true;
      bad.reportValidity();
      return;
    }
    setBusy(true);
    setErrors({});
    let failed = "";
    for (const id of order) {
      const part = parts.current.get(id);
      if (!part?.changes) continue;
      try {
        await part.save();
      } catch (err) {
        failed = id;
        setErrors({ [id]: errorText(err, t) });
        break;
      }
    }
    setBusy(false);
    toast(failed ? t("settings.savedPart") : t("common.saved"));
    if (failed) window.setTimeout(() => box.current?.querySelector(`[data-error="${failed}"]`)?.scrollIntoView({ block: "center" }));
  }

  useEffect(() => {
    if (!changes) return;
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    // Links inside the app do not fire beforeunload.
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element).closest?.("a[href]") as HTMLAnchorElement | null;
      if (!link || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || link.target || link.origin !== location.origin) return;
      if (link.pathname + link.search === location.pathname + location.search) return;
      e.preventDefault();
      e.stopPropagation();
      void confirm({ title: t("settings.leaveTitle"), text: t("settings.leaveText"), action: t("settings.leave"), danger: true })
        .then((leave) => { if (leave) router.push(link.pathname + link.search + link.hash); });
    };
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [changes, confirm, router, t]);

  const reset = () => { setErrors({}); parts.current.forEach((p) => p.reset()); };
  return (
    <FormContext.Provider value={registry}>
      <div ref={box} className="contents">{children}</div>
      {bar({ changes, busy, save: () => void save(), reset })}
    </FormContext.Provider>
  );
}

export function PartError({ id, title, error }: { id: string; title?: string; error: string | undefined }) {
  const t = useT();
  if (!error) return null;
  return <p className="note note--down" role="alert" data-error={id}><b>{title ?? t("settings.notSaved")}.</b> {error}</p>;
}
