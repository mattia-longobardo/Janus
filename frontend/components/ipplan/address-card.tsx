"use client";

import Link from "next/link";

import type { IpPlan } from "@/components/ipplan/use-ip-plan";
import { LinkBtn, Status, Tag } from "@/components/kit/basics";
import { useT } from "@/lib/i18n";
import type { Cell } from "@/lib/ipplan";
import { stateOf } from "@/lib/status";

/** Where a cell leads: its device, or the group that owns it. */
export function useCellAction() {
  const t = useT();
  return (c: Cell): { href: string; label: string } | null => {
    if (c.device) return { href: `/devices/${c.device.id}`, label: t("ipplan.openDevice") };
    if (c.zone === "range" && c.range!.kind !== "quarantine") return { href: `/groups?edit=${c.range!.id}`, label: t("ipplan.openGroup") };
    return c.zone === "none" ? { href: "/groups", label: t("ipplan.editGroups") } : null;
  };
}

export function isAssignable(c: Cell): boolean {
  return c.zone === "range";
}

/** What Janus knows about the chosen address. */
export function AddressCard({ plan, cell }: { plan: IpPlan; cell: Cell }) {
  const t = useT();
  const action = useCellAction()(cell);
  const { device } = cell;
  const use = device ? null : cell.zone === "none" ? t("ipplan.useNone") : cell.zone !== "range" ? null
    : cell.range!.kind === "quarantine" ? t("ipplan.useQuarantine") : cell.range!.kind === "guests" ? t("ipplan.useGuests") : null;
  return (
    <section className="card" aria-live="polite">
      <div className="card__h">
        <h2 className="card__t num ipbig">{cell.ip}</h2>
        <span className="sp" />
        {device ? <Status state={stateOf(device)}>{plan.stateName(cell)}</Status> : <Tag>{t(isAssignable(cell) ? "ipplan.free" : "ipplan.notAssignable")}</Tag>}
      </div>
      <dl className="kv card__b">
        <dt>{t("ipplan.zone")}</dt><dd>{plan.zoneName(cell)}</dd>
        {device && <><dt>{t("ipplan.device")}</dt><dd><Link className="ipdev" href={`/devices/${device.id}`}>{device.name || t("common.unnamed")}</Link></dd></>}
        {device?.mac && <><dt>MAC</dt><dd className="num">{device.mac}</dd></>}
        {device && <><dt>{t("ipplan.address")}</dt><dd>{t(cell.reserved ? "ipplan.fixed" : "ipplan.leased")}</dd></>}
        {use && <><dt>{t("ipplan.use")}</dt><dd>{use}</dd></>}
      </dl>
      <div className="card__f2">{action ? <LinkBtn href={action.href}>{action.label}</LinkBtn> : <small>{t("ipplan.noAction")}</small>}</div>
    </section>
  );
}
