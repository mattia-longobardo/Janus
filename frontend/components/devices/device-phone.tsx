"use client";

import { useState } from "react";

import { Tile } from "@/components/device-row";
import { BarAction } from "@/components/devices/bar-action";
import { IpSheet, RenameDialog } from "@/components/devices/device-sheets";
import { PhoneDns } from "@/components/devices/dns-phone";
import { EventList } from "@/components/devices/event-list";
import { PhoneInfo, PrimaryAction } from "@/components/devices/info-phone";
import { useSecurity, type DeviceState, type DeviceTab } from "@/components/devices/use-device";
import { HoursTag } from "@/components/hours";
import { Icon } from "@/components/icons";
import { LinkBtn, Status } from "@/components/kit/basics";
import { Sheet, useDialogs } from "@/components/kit/dialogs";
import { PhonePage, Section } from "@/components/kit/page";
import { Banner } from "@/components/kit/states";
import { ApproveForm } from "@/components/pending/approve-form";
import { useDeviceEvents } from "@/components/pending/use-pending";
import { useCanEdit } from "@/lib/can-edit";
import { useT } from "@/lib/i18n";
import { stateOf } from "@/lib/status";
import type { Device } from "@/lib/types";
import { useFormat } from "@/lib/use-format";

export function PhoneDevice({ device: d, state, tab, tabHref, fromMap }: { device: Device; state: DeviceState; tab: DeviceTab; tabHref: (tab: DeviceTab) => string; fromMap: boolean }) {
  const t = useT();
  const back = { href: tabHref("info"), label: d.name || t("common.unnamed") };
  if (tab === "dns") return <PhonePage title={t("devices.dns.title")} sub={back.label} back={back}><PhoneDns device={d} /></PhonePage>;
  if (tab === "events") return <PhonePage title={t("devices.tab.events")} sub={back.label} back={back}><Events device={d} /></PhonePage>;
  return <Main device={d} state={state} tabHref={tabHref} fromMap={fromMap} />;
}

function Main({ device: d, state, tabHref, fromMap }: { device: Device; state: DeviceState; tabHref: (tab: DeviceTab) => string; fromMap: boolean }) {
  const t = useT();
  const format = useFormat();
  const canEdit = useCanEdit();
  const { actions } = useDialogs();
  const security = useSecurity(d);
  const [open, setOpen] = useState<"rename" | "ip" | "approve" | null>(null);
  const status = stateOf(d);
  const name = d.name || t("common.unnamed");
  const ipGroup = d.static_ip !== null ? state.group : undefined;

  async function more() {
    const choice = await actions(name, [
      { value: "rename", label: t("devices.rename") },
      ...(security.canScan ? [{ value: "scan", label: t("devices.scanPorts") }] : []),
      ...(ipGroup ? [{ value: "ip", label: t("devices.changeIp") }] : []),
      ...(d.access === "pending" ? [{ value: "block", label: t("common.block"), danger: true }] : []),
      { value: "delete", label: t("common.delete"), danger: true },
    ]);
    if (choice === "rename" || choice === "ip") setOpen(choice);
    else if (choice === "scan") void security.scan();
    else if (choice === "block") void state.actions.block([d]);
    else if (choice === "delete") void state.remove();
  }
  return (
    <PhonePage
      title={name}
      large={false}
      back={fromMap ? { href: "/map", label: t("shell.mapShort") } : { href: "/devices", label: t("devices.title") }}
      actions={canEdit && <BarAction aria-label={t("devices.more")} aria-haspopup="dialog" onClick={() => void more()}><Icon name="more" /></BarAction>}
      act={<PrimaryAction device={d} state={state} onApprove={() => setOpen("approve")} />}
    >
      {state.error && <Banner title={t("devices.loadError")}>{state.error}</Banner>}
      <div className="hero">
        {state.look && <Tile look={state.look} state={status} large />}
        <div>
          <h1 data-large-title>{name}</h1>
          <p>{d.access === "guest" ? t("common.access.guest") : state.group?.name ?? t("devices.noGroup")}{d.private_mac && ` · ${t("common.privateMac")}`}</p>
          <p suppressHydrationWarning><Status state={status}>{t(`common.state.${status}`)}</Status> <HoursTag hours={d.hours} />{status !== "ok" && ` · ${d.online ? t("common.state.ok").toLowerCase() : format.ago(d.last_seen)}`}</p>
        </div>
      </div>
      <PhoneInfo device={d} state={state} security={security} tabHref={tabHref} />
      {open === "rename" && <RenameDialog device={d} onClose={() => setOpen(null)} />}
      {open === "ip" && ipGroup && <IpSheet device={d} group={ipGroup} onClose={() => setOpen(null)} />}
      {open === "approve" && <Sheet full title={t("common.approve")} onClose={() => setOpen(null)}><ApproveForm device={d} onDone={() => setOpen(null)} /></Sheet>}
    </PhonePage>
  );
}

function Events({ device }: { device: Device }) {
  const t = useT();
  const { data, error } = useDeviceEvents(device, 50);
  return (
    <Section>
      <EventList events={device.mac ? data : []} error={error} empty={t("devices.noEvents")} />
      {device.mac && <div className="pad-x xls"><LinkBtn className="wide" href={`/events?q=${encodeURIComponent(device.mac)}`}>{t("devices.openLog")}</LinkBtn></div>}
    </Section>
  );
}
