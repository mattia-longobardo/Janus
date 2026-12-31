"use client";

import { useEffect } from "react";

import { GroupGlyph, Icon } from "@/components/icons";
import { EventList } from "@/components/devices/event-list";
import { Btn, LinkBtn, Tag } from "@/components/kit/basics";
import { DesktopPage } from "@/components/kit/page";
import { EmptyState, Loaded } from "@/components/kit/states";
import { ApproveForm } from "@/components/pending/approve-form";
import { useAllGuests, useDeviceEvents, useHashId, usePending, useQuarantine, useSyncNow, type Uplink } from "@/components/pending/use-pending";
import { useT } from "@/lib/i18n";
import type { Device } from "@/lib/types";
import { useFormat } from "@/lib/use-format";

/** One request per row; open it to see the evidence and decide on the same row. */
export function DesktopPending() {
  const t = useT();
  const { data, error, reload, devices, uplink } = usePending();
  const { active: quarantine } = useQuarantine();
  const guests = useAllGuests();
  const sync = useSyncNow();
  const target = useHashId();

  return (
    <DesktopPage
      title={t("pending.title")}
      count={data && devices.length}
      description={t(quarantine ? "pending.leadQuarantine" : "pending.lead")}
      actions={<>
        {sync.available && <Btn write busy={sync.busy} onClick={() => void sync.run()}>{t(sync.dry ? "pending.syncPreview" : "pending.sync")}</Btn>}
        {guests.enabled && devices.length > 0 && <Btn write busy={guests.busy} onClick={() => void guests.run(devices)}>{t("pending.allGuests")}</Btn>}
      </>}
    >
      <Loaded data={data} error={error} onRetry={() => void reload()}>
        {() => devices.length === 0
          ? <div className="tw"><EmptyState icon="ok" title={t("pending.emptyTitle")} text={t("pending.emptyText")}><LinkBtn href="/">{t("pending.goHome")}</LinkBtn></EmptyState></div>
          : devices.map((d, i) => <Request key={d.id} device={d} uplink={uplink(d)} open={i === 0} target={d.id === target} />)}
      </Loaded>
    </DesktopPage>
  );
}

function Request({ device, uplink, open, target }: { device: Device; uplink: Uplink | null; open: boolean; target: boolean }) {
  const t = useT();
  const format = useFormat();
  const id = `req-${device.id}`;
  useEffect(() => {
    if (!target) return;
    const el = document.getElementById(id) as HTMLDetailsElement | null;
    if (el) el.open = true;
    el?.scrollIntoView({ block: "start" });
  }, [target, id]);

  return (
    <details className="req" id={id} open={open}>
      <summary>
        <GroupGlyph name="device" />
        <span className="req__n">{device.name || t("common.unnamed")}</span>
        <span className="num muted">{device.last_ip ?? "—"}</span>
        <Icon name="chevron" />
        <span className="req__m" suppressHydrationWarning>
          {t("pending.since", { ago: format.ago(device.first_seen) })} · {device.private_mac ? t("common.privateMac") : device.vendor ? `${device.vendor} · ${t("pending.vendorGuess")}` : t("pending.vendorUnknown")}
        </span>
      </summary>
      <Evidence device={device} uplink={uplink} />
      <ApproveForm device={device} onDone={() => {}} />
    </details>
  );
}

function Evidence({ device, uplink }: { device: Device; uplink: Uplink | null }) {
  const t = useT();
  const format = useFormat();
  const events = useDeviceEvents(device, 10);
  const quarantine = useQuarantine();
  return (
    <div className="req__b">
      <div>
        <h3>{t("pending.known")}</h3>
        <dl className="kv">
          <dt>MAC</dt><dd className="num">{device.mac ?? "—"} {device.private_mac && <Tag tone="warn">{t("pending.private")}</Tag>}</dd>
          <dt>{t("pending.vendor")}</dt><dd>{device.vendor ?? t(device.private_mac ? "pending.vendorHidden" : "pending.vendorUnknown")}</dd>
          <dt>{t("pending.dhcpName")}</dt><dd className="num">{device.dhcp_hostname ?? t("pending.notSent")}</dd>
          <dt>{t("pending.currentIp")}</dt><dd className="num">{device.last_ip ?? "—"} {quarantine.inside(device.last_ip) && <Tag>{t("common.quarantine")}</Tag>}</dd>
          {uplink && <><dt>{t("pending.uplink")}</dt><dd>{uplink.name}{uplink.signal !== null && `, ${t("pending.signal", { dbm: uplink.signal })}`}</dd></>}
          <dt>{t("pending.firstSeen")}</dt><dd className="num">{format.dateTime(device.first_seen)}</dd>
          <dt>{t("pending.lastSeen")}</dt><dd className="num">{device.online ? t("common.ago.now") : format.dateTime(device.last_seen)}</dd>
        </dl>
      </div>
      <div>
        <h3>{t("pending.events")}</h3>
        <EventList events={events.data} error={events.error} empty={t("pending.noEvents")} />
      </div>
    </div>
  );
}
