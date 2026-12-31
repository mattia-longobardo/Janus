"use client";

import clsx from "clsx";
import { useSearchParams } from "next/navigation";
import { useState, type KeyboardEvent } from "react";

import { AddressCard } from "@/components/ipplan/address-card";
import { BlockNav } from "@/components/ipplan/block-nav";
import { IpGrid } from "@/components/ipplan/grid";
import { writeUrl, type IpPlan } from "@/components/ipplan/use-ip-plan";
import { Btn, LinkBtn } from "@/components/kit/basics";
import { Card, DesktopPage } from "@/components/kit/page";
import { ErrorState, Skeleton } from "@/components/kit/states";
import { useT } from "@/lib/i18n";
import { findAddress, intToIp, ipToInt, type Block, type Range } from "@/lib/ipplan";
import { downloadCsv } from "@/lib/ipplan-csv";
import { vars } from "@/lib/vars";

export function Meter({ used, size }: { used: number; size: number }) {
  return <span className="meter" aria-hidden="true"><i {...vars({ width: `${Math.min(100, Math.round((used / size) * 100))}%` })} /></span>;
}

/** Desktop: one /24 at a time as a grid, the chosen address and the ranges on the right. The grid only reads. */
export function IpPlanDesktop({ plan }: { plan: IpPlan }) {
  const t = useT();
  const params = useSearchParams();
  const [picked, setPicked] = useState<number | null>(() => findAddress(params.get("ip") ?? "", plan.subnet));
  const [range, setRange] = useState(params.get("g") ?? "");
  const known = plan.ranges.find((r) => r.id === range);
  const start = known ? known.start : plan.gateway;
  const selected = picked !== null && picked >= plan.subnet.network && picked <= plan.subnet.broadcast ? picked : Math.max(plan.subnet.network, Math.min(plan.subnet.broadcast, start));
  const block = plan.blocks.find((b) => b.start <= selected && selected <= b.end) ?? plan.home;
  const groups = plan.ranges.filter((r) => r.kind !== "quarantine");
  const quarantine = plan.ranges.find((r) => r.kind === "quarantine");
  const pool = plan.ranges.find((r) => r.kind === "guests");
  const free = groups.filter((r) => r.kind === "group").reduce((sum, r) => { const u = plan.usage(r); return sum + u.size - u.used; }, 0);

  const select = (addr: number) => { setPicked(addr); writeUrl({ ip: intToIp(addr) }); };
  const go = (b: Block) => select(b.start);
  function highlight(id: string) {
    setRange(id);
    writeUrl({ g: id || null });
    const target = plan.ranges.find((r) => r.id === id);
    if (target && (target.start > block.end || target.end < block.start)) select(target.start);
  }

  return (
    <DesktopPage
      title={t("ipplan.title")} count={plan.cidr} description={t("ipplan.lead")}
      actions={<>
        <Btn disabled={!plan.devices.length} onClick={() => downloadCsv(plan.devices, plan.groups)}>{t("ipplan.export")}</Btn>
        <LinkBtn href="/groups">{t("ipplan.editGroups")}</LinkBtn>
      </>}
    >
      {!plan.loaded ? (plan.error ? <ErrorState title={t("ipplan.loadError")} text={plan.error} onRetry={plan.reload} /> : <Skeleton rows={8} />) : <>
        <p className="kpis">
          <span><b className="num">{plan.used}</b>{t("ipplan.inUse")}</span>
          <span><b className="num">{free}</b>{t("ipplan.freeInGroups")}</span>
          {quarantine && <span><b className="num">{plan.rangeText(quarantine)}</b>{t("ipplan.kpiQuarantine")}</span>}
          {pool && <span><b className="num">{plan.rangeText(pool)}</b>{t("ipplan.kpiPool")}</span>}
        </p>
        <div className="layout2">
          <section className="card" aria-labelledby="grid-title">
            <div className="card__h ipbar">
              <h2 className="card__t" id="grid-title">{t("ipplan.addresses")}</h2>
              <BlockNav plan={plan} block={block} onBlock={go} />
              <span className="sp" />
              <Find plan={plan} onFind={(addr) => {
                select(addr);
                window.setTimeout(() => document.querySelector<HTMLElement>(`[data-n="${addr}"]`)?.focus());
              }} />
              <select className="input" aria-label={t("ipplan.highlight")} value={known ? range : ""} onChange={(e) => highlight(e.target.value)}>
                <option value="">{t("ipplan.allGroups")}</option>
                {groups.map((r) => <option key={r.id} value={r.id}>{plan.rangeName(r)}</option>)}
              </select>
            </div>
            <IpGrid plan={plan} block={block} selected={selected} range={known ? range : ""} onSelect={select} />
            <Legend plan={plan} groups={groups} quarantine={Boolean(quarantine)} />
          </section>
          <aside className="side" aria-label={t("ipplan.details")}>
            <AddressCard plan={plan} cell={plan.cell(selected)} />
            {plan.blocks.length > 1 && <BusyBlocks plan={plan} block={block} onBlock={go} />}
            <Card title={t("ipplan.usage")}>
              {groups.length ? (
                <div className="use">
                  {groups.map((r) => {
                    const u = plan.usage(r);
                    return (
                      <button key={r.id} type="button" aria-pressed={range === r.id} onClick={() => highlight(range === r.id ? "" : r.id)} {...plan.rangeProps(r)}>
                        <span className="gbar" />
                        <span><b>{plan.rangeName(r)}</b> <span className="muted num">{plan.rangeText(r)}</span></span>
                        <span className="num">{t("ipplan.of", { used: u.used, size: u.size })}</span>
                        <Meter {...u} />
                      </button>
                    );
                  })}
                </div>
              ) : <div className="card__b muted">{t("ipplan.noRanges")}</div>}
            </Card>
          </aside>
        </div>
      </>}
    </DesktopPage>
  );
}

function Find({ plan, onFind }: { plan: IpPlan; onFind: (addr: number) => void }) {
  const t = useT();
  const [text, setText] = useState("");
  const [bad, setBad] = useState(false);
  const example = intToIp(Math.min(plan.subnet.broadcast, plan.gateway + 9));
  function onKey(e: KeyboardEvent) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const addr = findAddress(text, plan.subnet);
    setBad(addr === null);
    if (addr !== null) onFind(addr);
  }
  return (
    <span className="ipfind">
      <input
        className="input num" type="text" inputMode="decimal" autoComplete="off" aria-label={t("ipplan.find")} aria-invalid={bad || undefined} aria-describedby={bad ? "find-bad" : undefined}
        placeholder={plan.blocks.length > 1 ? t("ipplan.findFull", { ip: example }) : t("ipplan.findShort", { last: String(ipToInt(example) % 256), ip: example })}
        value={text} onChange={(e) => { setText(e.target.value); setBad(false); }} onKeyDown={onKey}
      />
      {bad && <small id="find-bad" className="err" role="alert">{t("ipplan.findBad", { cidr: plan.cidr })}</small>}
    </span>
  );
}

function Legend({ plan, groups, quarantine }: { plan: IpPlan; groups: Range[]; quarantine: boolean }) {
  const t = useT();
  return (
    <div className="leg2" role="group" aria-label={t("ipplan.legend")}>
      {groups.map((r) => <span key={r.id}><i className="cell is-used" aria-hidden="true" {...plan.rangeProps(r)} />{plan.rangeName(r)}</span>)}
      <span><i className="cell" data-z="infra" aria-hidden="true" />{t("common.infrastructure")}</span>
      {quarantine && <span><i className="cell" data-z="quar" aria-hidden="true" />{t("common.quarantine")}</span>}
      <span><i className="cell" data-z="none" aria-hidden="true" />{t("ipplan.zone.none")}</span>
      <span><i className="cell is-res" data-z="pool" aria-hidden="true" />{t("ipplan.reserved")}</span>
    </div>
  );
}

function BusyBlocks({ plan, block, onBlock }: { plan: IpPlan; block: Block; onBlock: (block: Block) => void }) {
  const t = useT();
  const busy = plan.info.filter((i) => i.ranges.length > 0);
  return (
    <Card title={t("ipplan.busyBlocks")} action={<small className="muted num">{t("ipplan.of", { used: busy.length, size: plan.blocks.length })}</small>}>
      <div className="use">
        {busy.map((i) => (
          <button key={i.block.start} type="button" aria-current={i.block.start === block.start || undefined} onClick={() => onBlock(i.block)}>
            <span className={clsx("gbar", i.block.start === block.start && "is-here")} />
            <b className="num">{i.block.label}</b>
            <span className="num">{t("ipplan.used", { n: i.used })}</span>
            <span className="muted names">{i.ranges.map(plan.rangeName).join(", ")}</span>
          </button>
        ))}
      </div>
    </Card>
  );
}
