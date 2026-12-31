"use client";

import Link from "next/link";
import { useState } from "react";

import { Tile } from "@/components/device-row";
import { GroupGlyph, Icon } from "@/components/icons";
import { Btn } from "@/components/kit/basics";
import { useDialogs } from "@/components/kit/dialogs";
import { useCanEdit } from "@/lib/can-edit";
import { colorProps } from "@/lib/colors";
import { useDeviceActions } from "@/lib/device-actions";
import { useT } from "@/lib/i18n";
import { issueSummary } from "@/lib/issues";
import { groupLook } from "@/lib/look";
import type { Device, Group } from "@/lib/types";
import { useFormat } from "@/lib/use-format";

/** Approve needs a group, block does not: name, address and access can be changed in Pending. */
function useDecision(device: Device, onDone: () => void) {
  const { approve, block } = useDeviceActions();
  const [group, setGroup] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (action: () => Promise<boolean>) => {
    setBusy(true);
    try {
      if (await action()) onDone();
    } finally {
      setBusy(false);
    }
  };
  return {
    group, setGroup, busy,
    approve: () => group !== null && run(() => approve(device, { name: device.dhcp_hostname ?? device.name, group_id: group })),
    block: () => run(() => block([device])),
  };
}

function useOrigin() {
  const t = useT();
  return (d: Device) => (d.private_mac ? t("overview.privateMac") : d.vendor ? t("overview.fromMac", { vendor: d.vendor }) : t("overview.noVendor"));
}

/** Desktop: one request in the panel. */
export function RequestItem({ device, groups, quarantined, onDone }: { device: Device; groups: Group[]; quarantined: boolean; onDone: () => void }) {
  const t = useT();
  const format = useFormat();
  const origin = useOrigin();
  const canEdit = useCanEdit();
  const d = useDecision(device, onDone);
  const name = device.dhcp_hostname ?? device.name ?? t("common.unnamed");
  return (
    <li>
      <GroupGlyph name="device" />
      <div className="feed__t"><Link className="feed__n" href={`/pending#${device.id}`} title={t("overview.moreChoices")}>{name}</Link>{device.first_seen && <time className="num" dateTime={device.first_seen}>{format.time(device.first_seen)}</time>}</div>
      <p className="feed__m">{origin(device)}. {device.last_ip && <><span className="num">{device.last_ip}</span>. </>}{quarantined && t("overview.noInternetYet")}</p>
      <div className="feed__a">
        <select className="input" aria-label={t("overview.groupFor", { name })} value={d.group ?? ""} disabled={!canEdit || d.busy} onChange={(e) => d.setGroup(e.target.value ? Number(e.target.value) : null)}>
          <option value="">{t("overview.chooseGroup")}</option>
          {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
        <Btn write disabled={d.group === null} busy={d.busy} onClick={d.approve}>{t("common.approve")}</Btn>
        <Btn write kind="danger" disabled={d.busy} onClick={d.block}>{t("common.block")}</Btn>
      </div>
    </li>
  );
}

/** Phone: the first request, as a card. */
export function RequestCard({ device, groups, quarantined, onDone }: { device: Device; groups: Group[]; quarantined: boolean; onDone: () => void }) {
  const t = useT();
  const format = useFormat();
  const origin = useOrigin();
  const canEdit = useCanEdit();
  const { pick } = useDialogs();
  const d = useDecision(device, onDone);
  const name = device.dhcp_hostname ?? device.name ?? t("common.unnamed");
  const chosen = groups.find((g) => g.id === d.group);
  async function chooseGroup() {
    const value = await pick(t("overview.groupFor", { name }), groups.map((g) => ({
      value: String(g.id), label: g.name, small: `${g.range_start} – ${g.range_end}`, lead: <span className="gbar" {...colorProps(g.color)} />,
    })), d.group === null ? null : String(d.group));
    if (value) d.setGroup(Number(value));
  }
  return (
    <article className="card card--wait" aria-labelledby={`r-${device.id}`}>
      <div className="card__h">
        <Tile look={chosen ? groupLook(chosen) : { icon: "device", color: null }} state="wait" />
        <div>
          <h3 className="card__t" id={`r-${device.id}`}>{name}</h3>
          {device.first_seen && <p className="card__m">{t("overview.newAt", { when: format.when(device.first_seen) })}</p>}
        </div>
      </div>
      <p className="card__p">{origin(device)}. {quarantined && t("overview.noInternetYet")}</p>
      <button type="button" className="pick" aria-haspopup="dialog" disabled={!canEdit || d.busy} onClick={chooseGroup}>
        <span className="pick__k">{t("common.group")}</span><span className="pick__v">{chosen?.name ?? t("overview.chooseGroup")}</span><Icon name="chevron" className="chev" />
      </button>
      <div className="b-row">
        <Btn write kind="danger" disabled={d.busy} onClick={d.block}>{t("common.block")}</Btn>
        <Btn write kind="primary" disabled={d.group === null} busy={d.busy} onClick={d.approve}>{t("common.approve")}</Btn>
      </div>
    </article>
  );
}

/** Desktop: a device with an issue. */
export function ProblemItem({ device, icon, onOpen }: { device: Device; icon: string; onOpen: () => void }) {
  const t = useT();
  const format = useFormat();
  return (
    <li>
      <GroupGlyph name={icon} />
      <div className="feed__t"><span>{device.name}</span><time className="num" suppressHydrationWarning>{format.ago(device.last_seen)}</time></div>
      <p className="feed__m">{issueSummary(device, t)}</p>
      <div className="feed__a"><Btn onClick={onOpen}>{t("common.details")}</Btn></div>
    </li>
  );
}
