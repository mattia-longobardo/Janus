"use client";

import { useRef, useState, type CSSProperties, type KeyboardEvent } from "react";

import type { Cell } from "@/lib/ipplan";

const COLS = 16;

/** Index of the cell a key moves to, or null for keys the grid does not handle. */
export function nextIndex(key: string, ctrl: boolean, active: number, count: number): number | null {
  const col = active % COLS;
  const moves: Record<string, number> = {
    ArrowRight: active + 1,
    ArrowLeft: active - 1,
    ArrowDown: active + COLS,
    ArrowUp: active - COLS,
    Home: ctrl ? 0 : active - col,
    End: ctrl ? count - 1 : active - col + COLS - 1,
    PageDown: active + COLS * 4,
    PageUp: active - COLS * 4,
  };
  if (!(key in moves)) return null;
  return Math.max(0, Math.min(count - 1, moves[key]));
}

/**
 * The addresses of one block as an ARIA grid with a roving tabindex: one Tab stop, arrows move by one cell,
 * Home/End to the start/end of the row, Ctrl+Home/End to the first/last address, PageUp/PageDown by four rows.
 */
export function IpGrid({
  label,
  cells,
  styleOf,
  titleOf,
}: {
  label: string;
  cells: Cell[];
  styleOf: (cell: Cell) => CSSProperties;
  titleOf: (cell: Cell) => string;
}) {
  const [focus, setFocus] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const active = Math.min(focus, Math.max(0, cells.length - 1));
  const rows: Cell[][] = [];
  for (let i = 0; i < cells.length; i += COLS) rows.push(cells.slice(i, i + COLS));

  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    const next = nextIndex(event.key, event.ctrlKey, active, cells.length);
    if (next === null) return;
    event.preventDefault();
    setFocus(next);
    root.current?.querySelector<HTMLElement>(`[data-index="${next}"]`)?.focus();
  }

  return (
    <div
      ref={root}
      role="grid"
      aria-label={label}
      aria-rowcount={rows.length}
      aria-colcount={Math.min(COLS, cells.length)}
      onKeyDown={onKey}
      className="flex w-[640px] flex-col gap-[5px] lg:w-[776px]"
    >
      {rows.map((row, r) => (
        <div role="row" aria-rowindex={r + 1} key={row[0].addr} className="grid grid-cols-16 gap-[5px]">
          {row.map((cell, c) => {
            const index = r * COLS + c;
            const title = titleOf(cell);
            return (
              <div
                key={cell.addr}
                role="gridcell"
                aria-colindex={c + 1}
                aria-label={title}
                title={title}
                data-index={index}
                tabIndex={index === active ? 0 : -1}
                onFocus={() => setFocus(index)}
                className="flex h-9 items-center justify-center rounded-md font-mono text-xs font-medium lg:h-11"
                style={styleOf(cell)}
              >
                {cell.octet}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
