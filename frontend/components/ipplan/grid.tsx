"use client";

import clsx from "clsx";
import { useRef, type KeyboardEvent } from "react";

import { zoneOf, type IpPlan } from "@/components/ipplan/use-ip-plan";
import { useT } from "@/lib/i18n";
import { nextAddress, type Block, type Cell } from "@/lib/ipplan";
import { stateOf } from "@/lib/status";

const COLUMNS = 16;

/** One block as rows of 16 cells. One Tab stop: arrows, Home and End (row), with Ctrl (block), Page Up and Down (4 rows). */
export function IpGrid({ plan, block, selected, range, onSelect }: { plan: IpPlan; block: Block; selected: number; range: string; onSelect: (addr: number) => void }) {
  const t = useT();
  const root = useRef<HTMLDivElement>(null);
  const cells = plan.cells(block);
  const rows = Array.from({ length: Math.ceil(cells.length / COLUMNS) }, (_, r) => cells.slice(r * COLUMNS, (r + 1) * COLUMNS));

  function onKey(e: KeyboardEvent) {
    const next = nextAddress(e.key, e.ctrlKey, selected, block);
    if (next === null) return;
    e.preventDefault();
    onSelect(next);
    root.current?.querySelector<HTMLElement>(`[data-n="${next}"]`)?.focus();
  }
  const cell = (c: Cell) => (
    <button
      key={c.addr} type="button" data-n={c.addr} data-z={zoneOf(c)} data-s={c.device ? stateOf(c.device) : undefined}
      className={clsx("cell", c.device && "is-used", c.reserved && "is-res", range && c.range?.id !== range && "is-dim")}
      aria-pressed={c.addr === selected} tabIndex={c.addr === selected ? 0 : -1} aria-label={plan.cellName(c)} title={plan.cellName(c)}
      onClick={() => onSelect(c.addr)}
      {...(c.range && c.zone === "range" ? plan.rangeProps(c.range) : {})}
    >
      {c.octet}
    </button>
  );
  return (
    <div className="ipg" role="group" ref={root} aria-label={t("ipplan.gridLabel", { n: cells.length, cidr: block.label })} aria-describedby="ip-keys" onKeyDown={onKey}>
      <p className="vh" id="ip-keys">{t("ipplan.keys")}</p>
      <span aria-hidden="true" />
      {Array.from({ length: COLUMNS }, (_, i) => <span key={i} className="ipg__x" aria-hidden="true">{cells.length < COLUMNS ? "" : `+${i}`}</span>)}
      {rows.map((row) => [<span key={`y${row[0].addr}`} className="ipg__y num" aria-hidden="true">{row[0].octet}</span>, ...row.map(cell)])}
    </div>
  );
}
