"use client";

import clsx from "clsx";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { isAssignable, useCellAction } from "@/components/ipplan/address-card";
import { BlockNav } from "@/components/ipplan/block-nav";
import { Meter } from "@/components/ipplan/desktop";
import { writeUrl, zoneOf, type IpPlan } from "@/components/ipplan/use-ip-plan";
import { Icon } from "@/components/icons";
import { LinkBtn, Status } from "@/components/kit/basics";
import { Sheet } from "@/components/kit/dialogs";
import { KvRow, PhonePage, Section } from "@/components/kit/page";
import { ErrorState, Skeleton } from "@/components/kit/states";
import { useI18n, useT } from "@/lib/i18n";
import { findAddress, intToIp, type Cell, type Range } from "@/lib/ipplan";
import { downloadCsv } from "@/lib/ipplan-csv";
import { stateOf } from "@/lib/status";

/** Phone: a picture of the block and the ranges, then `?g=<range>` for its addresses as cells to tap. */
export function IpPlanPhone({ plan }: { plan: IpPlan }) {
  const t = useT();
  const id = useSearchParams().get("g");
  const range = plan.ranges.find((r) => r.id === id);
  if (!plan.loaded) {
    return (
      <PhonePage title={t("ipplan.title")} back={{ href: "/more", label: t("shell.more") }}>
        <Section>{plan.error ? <ErrorState title={t("ipplan.loadError")} text={plan.error} onRetry={plan.reload} /> : <Skeleton rows={8} />}</Section>
      </PhonePage>
    );
  }
  return range ? <RangePage key={range.id} plan={plan} range={range} /> : <PlanPage plan={plan} />;
}

function PlanPage({ plan }: { plan: IpPlan }) {
  const { t, rich } = useI18n();
  const params = useSearchParams();
  const [start, setStart] = useState(() => findAddress(params.get("ip") ?? "", plan.subnet) ?? plan.home.start);
  const block = plan.blocks.find((b) => b.start <= start && start <= b.end) ?? plan.home;
  const cells = plan.cells(block);
  return (
    <PhonePage
      title={t("ipplan.title")} back={{ href: "/more", label: t("shell.more") }}
      sub={<><span className="num">{plan.cidr}</span> · {rich("ipplan.usedAddresses", { n: <span className="num">{plan.used}</span> }, plan.used)}</>}
      actions={<button type="button" className="ib" aria-label={t("ipplan.export")} disabled={!plan.devices.length} onClick={() => downloadCsv(plan.devices, plan.groups)}>{t("ipplan.exportShort")}</button>}
    >
      <Section>
        <h2 className="vh">{t("ipplan.picture")}</h2>
        <BlockNav plan={plan} block={block} onBlock={(b) => { setStart(b.start); writeUrl({ ip: intToIp(b.start) }); }} />
        <div className="ipo" role="img" aria-label={t("ipplan.pictureLabel", { n: cells.length, used: cells.filter((c) => c.device).length })}>
          {cells.map((c) => (
            <i key={c.addr} data-z={zoneOf(c)} data-s={c.device && stateOf(c.device) === "down" ? "down" : undefined} className={c.device ? "u" : undefined} {...(c.range && c.zone === "range" ? plan.rangeProps(c.range) : {})} />
          ))}
        </div>
        <p className="mleg2">
          <span><i data-g="iot" aria-hidden="true" />{t("ipplan.inUse")}</span><span><i className="f" data-g="iot" aria-hidden="true" />{t("ipplan.freeLow")}</span>
          <span><i className="is-out" aria-hidden="true" />{t("ipplan.outsideLow")}</span><span><i className="is-down" aria-hidden="true" />{t("ipplan.blockedLow")}</span>
        </p>
      </Section>
      <Section title={t("ipplan.ranges")} foot={t(plan.ranges.length ? "ipplan.outside" : "ipplan.noRanges")}>
        {plan.ranges.length > 0 && (
          <ul className="list">
            {plan.ranges.map((r) => {
              const u = plan.usage(r);
              const here = r.start <= block.end && r.end >= block.start;
              return (
                <li key={r.id}>
                  <Link className="row" href={`/ip-plan?g=${r.id}`} {...plan.rangeProps(r)}>
                    <span className="gbar" />
                    <span className="row__b">
                      <span className="row__t">{plan.rangeName(r)}</span>
                      <span className="row__m num">{plan.rangeText(r)}</span>
                      <span className="row__m">{t("groups.usedOfInUse", { used: u.used, size: u.size })}{!here && ` · ${t("ipplan.otherBlock")}`}</span>
                      <Meter {...u} />
                    </span>
                    <Icon name="chevron" className="chev" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </PhonePage>
  );
}

function RangePage({ plan, range }: { plan: IpPlan; range: Range }) {
  const t = useT();
  const only = plan.blocks.filter((b) => b.start <= range.end && b.end >= range.start);
  const [start, setStart] = useState(only[0]?.start);
  const [open, setOpen] = useState<number | null>(null);
  const block = only.find((b) => b.start === start) ?? only[0];
  const cells = block ? plan.cells(block).filter((c) => c.addr >= range.start && c.addr <= range.end) : [];
  const used = cells.filter((c) => c.device);
  const u = plan.usage(range);
  const props = plan.rangeProps(range);
  return (
    <PhonePage
      title={plan.rangeName(range)} back={{ href: "/ip-plan", label: t("ipplan.title") }}
      sub={<><span className="num">{plan.rangeText(range)}</span> · {t("groups.usedOfInUse", { used: u.used, size: u.size })}</>}
    >
      <Section>
        <h2 className="vh">{t("ipplan.addresses")}</h2>
        {block && <BlockNav plan={plan} block={block} only={only} onBlock={(b) => setStart(b.start)} />}
        <div className="ipb">
          {cells.map((c) => (
            <button
              key={c.addr} type="button" className={clsx("ipc", c.device && "is-used", c.reserved && "is-res")} data-z={zoneOf(c)} data-s={c.device ? stateOf(c.device) : undefined}
              aria-haspopup="dialog" aria-label={plan.cellName(c)} onClick={() => setOpen(c.addr)} {...(c.zone === "range" ? props : {})}
            >
              {c.octet}
            </button>
          ))}
        </div>
        <p className="mleg2" {...props}>
          <span><i aria-hidden="true" />{t("ipplan.inUse")}</span><span><i className="f" aria-hidden="true" />{t("ipplan.freeLow")}</span><span><i className="is-res" aria-hidden="true" />{t("ipplan.reservedLow")}</span>
        </p>
      </Section>
      <Section title={t("ipplan.inUseTitle")}>
        <ul className="list">
          {used.map((c) => (
            <li key={c.addr}>
              <Link className="row" href={`/devices/${c.device!.id}`}>
                <span className="row__b">
                  <span className="row__t">{c.device!.name || t("common.unnamed")}</span>
                  <span className="row__m"><span className="num">{c.ip}</span>{c.reserved && ` · ${t("ipplan.reservedLow")}`}</span>
                </span>
                {stateOf(c.device!) !== "ok" && <Status state={stateOf(c.device!)}>{plan.stateName(c)}</Status>}
                <Icon name="chevron" className="chev" />
              </Link>
            </li>
          ))}
          {!used.length && <li className="row row--kv"><span className="row__k">{t("ipplan.noneInUse")}</span></li>}
        </ul>
      </Section>
      {open !== null && <AddressSheet plan={plan} cell={plan.cell(open)} onClose={() => setOpen(null)} />}
    </PhonePage>
  );
}

function AddressSheet({ plan, cell, onClose }: { plan: IpPlan; cell: Cell; onClose: () => void }) {
  const t = useT();
  const action = useCellAction()(cell);
  return (
    <Sheet title={cell.ip} onClose={onClose}>
      <ul className="list">
        <KvRow label={t("ipplan.zone")}>{plan.zoneName(cell)}</KvRow>
        {cell.device && <KvRow label={t("ipplan.device")}>{cell.device.name || t("common.unnamed")}</KvRow>}
        {cell.device?.mac && <KvRow label="MAC"><span className="num">{cell.device.mac}</span></KvRow>}
        <KvRow label={t("ipplan.address")}>{t(cell.device ? (cell.reserved ? "ipplan.fixed" : "ipplan.leased") : isAssignable(cell) ? "ipplan.free" : "ipplan.notAssignable")}</KvRow>
      </ul>
      <div className="sheet__b sform">{action ? <LinkBtn href={action.href}>{action.label}</LinkBtn> : <p className="sec__f">{t("ipplan.noAction")}</p>}</div>
    </Sheet>
  );
}
