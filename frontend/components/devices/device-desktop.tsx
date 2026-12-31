"use client";

import Link from "next/link";
import { useState } from "react";

import { DesktopDns } from "@/components/devices/dns-desktop";
import { RenameDialog } from "@/components/devices/device-sheets";
import { EventList } from "@/components/devices/event-list";
import { DesktopInfo } from "@/components/devices/info-desktop";
import type { DeviceState, DeviceTab } from "@/components/devices/use-device";
import { HoursTag } from "@/components/hours";
import { GroupGlyph } from "@/components/icons";
import { Btn, LinkBtn, Status, Tag } from "@/components/kit/basics";
import { DesktopPage } from "@/components/kit/page";
import { Banner } from "@/components/kit/states";
import { useDeviceEvents } from "@/components/pending/use-pending";
import { colorProps } from "@/lib/colors";
import { deviceIp } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { stateOf } from "@/lib/status";
import type { Device } from "@/lib/types";
import { useFormat } from "@/lib/use-format";

const TABS = ["info", "dns", "events"] as const;

export function DesktopDevice({ device: d, state, tab, tabHref, fromMap }: { device: Device; state: DeviceState; tab: DeviceTab; tabHref: (tab: DeviceTab) => string; fromMap: boolean }) {
  const t = useT();
  const format = useFormat();
  const [renaming, setRenaming] = useState(false);
  const { group, actions, look } = state;
  const status = stateOf(d);
  const name = d.name || t("common.unnamed");
  return (
    <DesktopPage title={name} header={false}>
      <nav className="crumbs" aria-label={t("devices.path")}>
        {fromMap ? <Link href="/map">{t("shell.map")}</Link> : <Link href="/devices">{t("devices.title")}</Link>}<span aria-hidden="true">/</span>
        {!fromMap && group && <><Link href={`/devices?g=${group.id}`}>{group.name}</Link><span aria-hidden="true">/</span></>}
        <span aria-current="page">{name}</span>
      </nav>
      <header className="dh">
        <span className="dh__i" aria-hidden="true" {...colorProps(look?.color)}>{look && <GroupGlyph name={look.icon} />}</span>
        <div>
          <h1>{name}</h1>
          <p>
            <Status state={status}>{t(`common.state.${status}`)}</Status>
            {status === "off" && <span className="num" suppressHydrationWarning>{format.ago(d.last_seen)}</span>}
            <HoursTag hours={d.hours} />
            <span>{group && <i className="gc" {...colorProps(group.color)} />} {d.access === "guest" ? t("common.access.guest") : group?.name ?? t("devices.noGroup")}</span>
            <span className="num">{deviceIp(d) ?? "—"}</span>
            {d.private_mac && <Tag>{t("common.privateMac")}</Tag>}
          </p>
        </div>
        <span className="sp" />
        <div className="dh__a">
          {d.access === "pending" && <LinkBtn kind="primary" href={`/pending#${d.id}`}>{t("devices.approve")}</LinkBtn>}
          {d.access !== "blocked" ? <Btn kind="danger" write onClick={() => void actions.block([d])}>{t("common.block")}</Btn>
            : group && <Btn kind="primary" write onClick={() => void actions.unblock(d)}>{t("common.unblock")}</Btn>}
          <Btn write onClick={() => setRenaming(true)}>{t("devices.rename")}</Btn>
          <Btn kind="danger" write onClick={() => void state.remove()}>{t("common.delete")}</Btn>
        </div>
      </header>
      {state.error && <div className="banners"><Banner title={t("devices.loadError")}>{state.error}</Banner></div>}
      <nav className="tabs2" aria-label={t("devices.sections")}>
        {TABS.map((id) => <Link key={id} href={tabHref(id)} scroll={false} aria-current={tab === id ? "page" : undefined}>{t(`devices.tab.${id}`)}</Link>)}
      </nav>
      {tab === "dns" ? <DesktopDns device={d} /> : tab === "events" ? <Events device={d} /> : <DesktopInfo device={d} state={state} />}
      {renaming && <RenameDialog device={d} onClose={() => setRenaming(false)} />}
    </DesktopPage>
  );
}

function Events({ device }: { device: Device }) {
  const t = useT();
  const { data, error } = useDeviceEvents(device, 50);
  return (
    <section className="card">
      <EventList events={device.mac ? data : []} error={error} empty={t("devices.noEvents")} />
      {device.mac && <p className="card__f"><Link href={`/events?q=${encodeURIComponent(device.mac)}`}>{t("devices.openLog")}</Link></p>}
    </section>
  );
}
