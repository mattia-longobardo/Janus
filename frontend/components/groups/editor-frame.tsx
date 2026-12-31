"use client";

import { useEffect, useRef, type FormEvent, type ReactNode } from "react";

import { Icon } from "@/components/icons";
import { Btn } from "@/components/kit/basics";
import { Note } from "@/components/kit/states";
import { useT } from "@/lib/i18n";

/** Desktop side panel with one form: title, blocks, and Cancel and Save at the bottom. */
export function EditorFrame({ title, children, foot, error, busy, canSave, onSave, onClose }: {
  title: string; children: ReactNode; foot?: ReactNode; error?: string | null; busy: boolean; canSave: boolean; onSave: () => void; onClose: () => void;
}) {
  const t = useT();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);
  function onSubmit(e: FormEvent) {
    e.preventDefault();
    onSave();
  }
  return (
    <aside className="side" aria-labelledby="editor-title">
      <form className="card" onSubmit={onSubmit} noValidate>
        <div className="card__h">
          <h2 className="card__t" id="editor-title" ref={heading} tabIndex={-1}>{title}</h2>
          <span className="sp" />
          <button type="button" className="btn btn--ghost btn--icon" aria-label={t("common.close")} onClick={onClose}><Icon name="close" /></button>
        </div>
        {children}
        {error && <div className="blk"><Note tone="down">{error}</Note></div>}
        <div className="card__f2">
          {foot}
          <span className="ends">
            <Btn onClick={onClose}>{t("common.cancel")}</Btn>
            <Btn kind="primary" type="submit" write busy={busy} disabled={!canSave}>{t("common.save")}</Btn>
          </span>
        </div>
      </form>
    </aside>
  );
}
