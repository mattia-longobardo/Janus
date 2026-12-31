"use client";

import { useRef, type PointerEvent, type ReactNode } from "react";

import { useCanEdit } from "@/lib/can-edit";

const BUTTON = 84;

/**
 * Drag the row left to uncover its buttons. They stay out of the Tab order: the same commands are on the device page
 * and in select mode.
 */
export function SwipeRow({ actions, children }: { actions: { label: string; kind: "move" | "block"; run: () => void }[]; children: ReactNode }) {
  const item = useRef<HTMLLIElement>(null);
  const drag = useRef<{ x: number; from: number; dx: number } | null>(null);
  const open = useRef(0);
  const canEdit = useCanEdit();
  const width = actions.length * BUTTON;

  const shift = (x: number) => item.current?.querySelector<HTMLElement>(".row")?.style.setProperty("transform", x ? `translateX(${x}px)` : "");
  const settle = (x: number) => { open.current = x; shift(x); };
  function onMove(e: PointerEvent) {
    const d = drag.current;
    if (!d) return;
    d.dx = e.clientX - d.x;
    if (Math.abs(d.dx) < 8) return;
    item.current?.classList.add("is-drag");
    shift(Math.min(0, Math.max(-width, d.from + d.dx)));
  }
  function onEnd() {
    const d = drag.current;
    if (!d) return;
    item.current?.classList.remove("is-drag");
    if (Math.abs(d.dx) >= 8) settle(d.from + d.dx < -width / 3 ? -width : 0);
    window.setTimeout(() => { drag.current = null; });
  }
  if (!canEdit || !actions.length) return <li>{children}</li>;
  return (
    <li
      ref={item}
      className="swipe"
      onPointerDown={(e) => { if (e.isPrimary && (e.target as HTMLElement).closest(".row")) drag.current = { x: e.clientX, from: open.current, dx: 0 }; }}
      onPointerMove={onMove}
      onPointerUp={onEnd}
      onPointerCancel={onEnd}
      onClickCapture={(e) => {
        // The end of a drag, or a tap on an open row, is not a visit.
        if (!(e.target as HTMLElement).closest(".row")) return;
        if (Math.abs(drag.current?.dx ?? 0) < 8 && !open.current) return;
        e.preventDefault();
        e.stopPropagation();
        if (Math.abs(drag.current?.dx ?? 0) < 8) settle(0);
      }}
    >
      <span className="swipe__a" aria-hidden="true">
        {actions.map((a) => <button key={a.kind} type="button" tabIndex={-1} className={`is-${a.kind}`} onClick={() => { settle(0); a.run(); }}>{a.label}</button>)}
      </span>
      {children}
    </li>
  );
}
