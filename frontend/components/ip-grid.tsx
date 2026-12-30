"use client";

import clsx from "clsx";
import { useRef, useState, type CSSProperties, type KeyboardEvent } from "react";

import type { Cell } from "@/lib/ipplan";

export type CellKind = "gateway" | "reserved" | "used" | "free" | "quarantine" | "guest" | "unassigned";

export type CellView = { kind: CellKind; label: string; color?: string; online?: boolean };

const COLS = 16;

function cellStyle(view: CellView): CSSProperties | undefined {
  if (!view.color) return undefined;
  const mix = view.kind === "used" ? 28 : 14;
  return {
    background: `color-mix(in srgb, ${view.color} ${mix}%, var(--card))`,
    boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${view.color} ${view.kind === "used" ? 70 : 40}%, transparent)`,
  };
}

/**
 * The addresses of one block as an ARIA grid with a roving tabindex: one Tab stop, arrows move by one cell,
 * Home/End go to the start/end of the row, Ctrl+Home/End to the first/last address, Enter or Space selects.
 */
export function IpGrid({
  label,
  cells,
  describe,
  selected,
  onSelect,
}: {
  label: string;
  cells: Cell[];
  describe: (cell: Cell) => CellView;
  selected: number | null;
  onSelect: (cell: Cell) => void;
}) {
  const [focus, setFocus] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const active = Math.min(focus, cells.length - 1);
  const rows: Cell[][] = [];
  for (let i = 0; i < cells.length; i += COLS) rows.push(cells.slice(i, i + COLS));

  function move(to: number) {
    const next = Math.max(0, Math.min(cells.length - 1, to));
    setFocus(next);
    root.current?.querySelector<HTMLElement>(`[data-index="${next}"]`)?.focus();
  }

  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    const col = active % COLS;
    const keys: Record<string, () => void> = {
      ArrowRight: () => move(active + 1),
      ArrowLeft: () => move(active - 1),
      ArrowDown: () => move(active + COLS),
      ArrowUp: () => move(active - COLS),
      Home: () => move(event.ctrlKey ? 0 : active - col),
      End: () => move(event.ctrlKey ? cells.length - 1 : Math.min(cells.length - 1, active - col + COLS - 1)),
      PageDown: () => move(active + COLS * 4),
      PageUp: () => move(active - COLS * 4),
      Enter: () => onSelect(cells[active]),
      " ": () => onSelect(cells[active]),
    };
    const run = keys[event.key];
    if (!run) return;
    event.preventDefault();
    run();
  }

  return (
    <div
      ref={root}
      role="grid"
      aria-label={label}
      aria-rowcount={rows.length}
      aria-colcount={Math.min(COLS, cells.length)}
      onKeyDown={onKey}
      className="flex flex-col gap-[5px]"
    >
      {rows.map((row, r) => (
        <div role="row" aria-rowindex={r + 1} key={r} className="grid grid-cols-16 gap-[5px]">
          {row.map((cell, c) => {
            const index = r * COLS + c;
            const view = describe(cell);
            const isSelected = selected === cell.addr;
            return (
              <div
                key={cell.addr}
                role="gridcell"
                aria-colindex={c + 1}
                aria-selected={isSelected}
                aria-label={`${cell.ip}, ${view.label}`}
                title={`${cell.ip} — ${view.label}`}
                data-index={index}
                data-kind={view.kind}
                tabIndex={index === active ? 0 : -1}
                onClick={() => {
                  setFocus(index);
                  onSelect(cell);
                }}
                onFocus={() => setFocus(index)}
                className={clsx(
                  "relative flex h-9 min-w-0 cursor-pointer select-none items-center justify-center rounded-md font-mono text-xs outline-offset-1 lg:h-10",
                  view.kind === "gateway" && "bg-inv-bg text-inv-fg",
                  view.kind === "reserved" && "text-muted shadow-[inset_0_0_0_1px_var(--line)]",
                  view.kind === "unassigned" && "bg-card text-muted shadow-[inset_0_0_0_1px_var(--line2)]",
                  view.kind === "used" && "text-text",
                  (view.kind === "free" || view.kind === "quarantine" || view.kind === "guest") && "text-text2",
                  isSelected && "!shadow-[inset_0_0_0_2px_var(--accent)]",
                )}
                style={cellStyle(view)}
              >
                {cell.octet}
                {view.kind === "used" && (
                  <span aria-hidden className="led absolute right-1 top-1 !size-1.5" data-state={view.online ? "on" : "off"} />
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
