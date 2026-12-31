"use client";

import Link from "next/link";
import { useId, useRef } from "react";

import { Icon } from "@/components/icons";
import { useCanEdit } from "@/lib/can-edit";

export type MenuItem = { label: string; href?: string; onClick?: () => void; danger?: boolean };

const GAP = 4;

/** "…" button with a short list of commands in a native popover: Esc and a click outside close it. */
export function RowMenu({ label, items }: { label: string; items: readonly MenuItem[] }) {
  const id = useId();
  const canEdit = useCanEdit();
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  function place() {
    const [at, box] = [button.current?.getBoundingClientRect(), menu.current?.getBoundingClientRect()];
    if (!at || !box || !menu.current) return;
    const below = at.bottom + GAP + box.height <= window.innerHeight;
    menu.current.style.setProperty("top", `${below ? at.bottom + GAP : at.top - GAP - box.height}px`);
    menu.current.style.setProperty("left", `${Math.max(GAP, at.right - box.width)}px`);
  }
  const close = () => menu.current?.hidePopover?.();
  return (
    <>
      <button ref={button} type="button" className="act" aria-label={label} popoverTarget={id}><Icon name="more" /></button>
      <div ref={menu} id={id} popover="auto" className="rmenu" onToggle={(e) => e.newState === "open" && place()}>
        {items.map((item) => item.href
          ? <Link key={item.label} href={item.href}>{item.label}</Link>
          : <button key={item.label} type="button" className={item.danger ? "is-danger" : undefined} disabled={!canEdit} onClick={() => { close(); item.onClick?.(); }}>{item.label}</button>)}
      </div>
    </>
  );
}
