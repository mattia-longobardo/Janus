"use client";

import { useRef } from "react";

import type { IpPlan } from "@/components/ipplan/use-ip-plan";
import { Icon } from "@/components/icons";
import { useT } from "@/lib/i18n";
import type { Block } from "@/lib/ipplan";

/** Previous, choose, next: only for subnets with more than one /24. `only` limits it to the blocks of a range. */
export function BlockNav({ plan, block, only, onBlock }: { plan: IpPlan; block: Block; only?: readonly Block[]; onBlock: (block: Block) => void }) {
  const t = useT();
  const select = useRef<HTMLSelectElement>(null);
  const list = plan.info.filter((i) => !only || only.some((b) => b.start === i.block.start));
  if (list.length < 2) return null;
  const at = list.findIndex((i) => i.block.start === block.start);
  const full = list.filter((i) => i.ranges.length > 0);
  const rest = list.filter((i) => i.ranges.length === 0);
  const option = ({ block: b, used, ranges }: (typeof list)[number]) => (
    <option key={b.start} value={b.start}>{b.label}{used ? ` · ${t("ipplan.used", { n: used })}` : ranges.length ? ` · ${t("ipplan.noneUsed")}` : ""}</option>
  );
  const go = (to: Block | undefined) => { if (to) { onBlock(to); select.current?.focus(); } };
  return (
    <div className="blkn" role="group" aria-label={t("ipplan.blocks")}>
      <button type="button" className="xb xb--icon blkn__p" disabled={at <= 0} aria-label={t("ipplan.previousBlock")} onClick={() => go(list[at - 1]?.block)}><Icon name="chevron" /></button>
      <select ref={select} className="input num" aria-label={t("ipplan.block")} value={block.start} onChange={(e) => go(list.find((i) => i.block.start === Number(e.target.value))?.block)}>
        {full.length > 0 && <optgroup label={t("ipplan.withGroups")}>{full.map(option)}</optgroup>}
        {rest.length > 0 && <optgroup label={t("ipplan.empty")}>{rest.map(option)}</optgroup>}
      </select>
      <button type="button" className="xb xb--icon" disabled={at >= list.length - 1} aria-label={t("ipplan.nextBlock")} onClick={() => go(list[at + 1]?.block)}><Icon name="chevron" /></button>
    </div>
  );
}
